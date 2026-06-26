'use strict';

const { normalizeText } = require('./text');

const BANGLA_DIGITS = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
const convertBanglaDigits = (text) => text.replace(/[০-৯]/g, (ch) => BANGLA_DIGITS[ch] || ch);

const toAmountCandidates = (text) => {
  if (typeof text !== 'string') return [];
  const ascii = convertBanglaDigits(text);
  const matches = ascii.match(/\b\d[\d,]*(?:\.\d+)?\b/g) || [];
  return matches
    .map((m) => Number(m.replace(/,/g, '')))
    .filter((n) => Number.isFinite(n) && n > 0);
};

const scoreTransaction = (tx, complaintTokens, complaintAmounts, complaintLower) => {
  let score = 0;
  const amount = Number(tx.amount);
  if (Number.isFinite(amount)) {
    if (complaintAmounts.includes(amount)) score += 5;
    const closest = complaintAmounts
      .map((a) => Math.abs(a - amount))
      .reduce((min, cur) => (cur < min ? cur : min), Infinity);
    if (Number.isFinite(closest) && closest > 0 && closest <= Math.max(1, amount * 0.05)) {
      score += 2;
    }
  }
  const merchant = normalizeText(tx.merchant || tx.counterparty || tx.description || '');
  for (const token of complaintTokens) {
    if (token.length < 3) continue;
    if (merchant && merchant.includes(token)) {
      score += 2;
    }
    if (tx.transaction_id && normalizeText(tx.transaction_id).includes(token)) {
      score += 4;
    }
  }
  if (tx.status && complaintLower.includes(normalizeText(tx.status))) {
    score += 1;
  }
  return score;
};

const extractTokens = (text) => normalizeText(text)
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .split(/\s+/)
  .filter((t) => t.length >= 3);

const findRelevantTransaction = (complaint, transactions) => {
  if (!Array.isArray(transactions) || transactions.length === 0) return null;
  const text = typeof complaint === 'string' ? complaint : '';
  if (!text.trim()) return null;

  const tokens = extractTokens(text);
  const amounts = toAmountCandidates(text);
  const complaintLower = normalizeText(text);

  const scored = transactions
    .map((tx, index) => ({ tx, index, score: scoreTransaction(tx, tokens, amounts, complaintLower) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return null;
  return scored[0].tx;
};

const findPossibleDuplicates = (transactions) => {
  if (!Array.isArray(transactions) || transactions.length < 2) return [];
  const groups = {};
  for (const tx of transactions) {
    const key = `${tx.amount}|${tx.counterparty || tx.merchant || ''}|${tx.type || ''}`;
    if (!groups[key]) groups[key] = [];
    groups[key].push(tx);
  }
  for (const key of Object.keys(groups)) {
    if (groups[key].length >= 2) {
      groups[key].sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    }
  }
  return Object.values(groups).filter((g) => g.length >= 2);
};

const countTransactionsToRecipient = (transactions, counterparty) => {
  if (!Array.isArray(transactions) || !counterparty) return 0;
  const normalizedTarget = normalizeText(counterparty);
  return transactions.filter((tx) => {
    const cp = normalizeText(tx.counterparty || '');
    return cp === normalizedTarget;
  }).length;
};

const getRecentTransfersToRecipient = (transactions, counterparty, days = 30) => {
  if (!Array.isArray(transactions) || !counterparty) return [];
  const normalizedTarget = normalizeText(counterparty);
  const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
  return transactions.filter((tx) => {
    const cp = normalizeText(tx.counterparty || '');
    const ts = new Date(tx.timestamp || 0).getTime();
    return cp === normalizedTarget && ts >= cutoff && tx.type === 'transfer';
  });
};

module.exports = {
  findRelevantTransaction,
  findPossibleDuplicates,
  countTransactionsToRecipient,
  getRecentTransfersToRecipient
};
