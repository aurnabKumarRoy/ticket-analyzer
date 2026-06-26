'use strict';

const { ValidationError } = require('../errors/AppError');
const { LANGUAGES, CHANNELS, USER_TYPES } = require('../constants/enums');

const MAX_COMPLAINT_LENGTH = 4000;
const MAX_TRANSACTIONS = 500;

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const normalizeTransaction = (tx) => {
  if (!isPlainObject(tx)) return null;
  const out = {};
  if (typeof tx.transaction_id === 'string') out.transaction_id = tx.transaction_id.slice(0, 100);
  if (typeof tx.transactionId === 'string') out.transaction_id = tx.transactionId.slice(0, 100);
  if (typeof tx.id === 'string') out.transaction_id = tx.id.slice(0, 100);
  if (typeof tx.merchant === 'string') out.merchant = tx.merchant.slice(0, 200);
  if (typeof tx.counterparty === 'string') out.counterparty = tx.counterparty.slice(0, 200);
  if (typeof tx.description === 'string') out.description = tx.description.slice(0, 200);
  if (typeof tx.amount !== 'undefined') {
    const num = Number(tx.amount);
    if (Number.isFinite(num)) out.amount = num;
  }
  if (typeof tx.currency === 'string') out.currency = tx.currency.slice(0, 10);
  if (typeof tx.status === 'string') out.status = tx.status.slice(0, 50);
  if (typeof tx.timestamp === 'string') out.timestamp = tx.timestamp.slice(0, 50);
  if (typeof tx.date === 'string') out.timestamp = tx.date.slice(0, 50);
  if (typeof tx.type === 'string') out.type = tx.type.slice(0, 50);
  return Object.keys(out).length ? out : null;
};

const validateAnalyzeTicketRequest = (body) => {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object');
  }

  const {
    ticket_id,
    complaint,
    language,
    channel,
    user_type,
    campaign_context,
    transaction_history: txHistory,
    metadata
  } = body;

  if (typeof ticket_id !== 'string' || !ticket_id.trim()) {
    throw new ValidationError('Field "ticket_id" is required and must be a non-empty string', {
      field: 'ticket_id'
    });
  }

  if (typeof complaint !== 'string' || !complaint.trim()) {
    throw new ValidationError('Field "complaint" is required and must be a non-empty string', {
      field: 'complaint'
    });
  }
  if (complaint.length > MAX_COMPLAINT_LENGTH) {
    throw new ValidationError(`Field "complaint" exceeds maximum length of ${MAX_COMPLAINT_LENGTH} characters`, {
      field: 'complaint'
    });
  }

  if (language !== undefined && language !== null && !LANGUAGES.includes(language)) {
    throw new ValidationError(`Field "language" must be one of: ${LANGUAGES.join(', ')}`, {
      field: 'language'
    });
  }

  if (channel !== undefined && channel !== null && !CHANNELS.includes(channel)) {
    throw new ValidationError(`Field "channel" must be one of: ${CHANNELS.join(', ')}`, {
      field: 'channel'
    });
  }

  if (user_type !== undefined && user_type !== null && !USER_TYPES.includes(user_type)) {
    throw new ValidationError(`Field "user_type" must be one of: ${USER_TYPES.join(', ')}`, {
      field: 'user_type'
    });
  }

  if (campaign_context !== undefined && campaign_context !== null && typeof campaign_context !== 'string') {
    throw new ValidationError('Field "campaign_context" must be a string if provided', {
      field: 'campaign_context'
    });
  }

  if (metadata !== undefined && metadata !== null && !isPlainObject(metadata)) {
    throw new ValidationError('Field "metadata" must be a JSON object if provided', {
      field: 'metadata'
    });
  }

  let transactions = [];
  if (txHistory !== undefined && txHistory !== null) {
    if (!Array.isArray(txHistory)) {
      throw new ValidationError('Field "transaction_history" must be an array if provided', {
        field: 'transaction_history'
      });
    }
    if (txHistory.length > MAX_TRANSACTIONS) {
      throw new ValidationError(`Field "transaction_history" exceeds maximum of ${MAX_TRANSACTIONS} items`, {
        field: 'transaction_history'
      });
    }
    for (const raw of txHistory) {
      const normalized = normalizeTransaction(raw);
      if (normalized) transactions.push(normalized);
    }
  }

  return {
    ticket_id: ticket_id.trim(),
    complaint: complaint.trim(),
    language: language || undefined,
    channel: channel || undefined,
    user_type: user_type || undefined,
    campaign_context: campaign_context || undefined,
    transaction_history: transactions,
    metadata: metadata || undefined
  };
};

module.exports = {
  validateAnalyzeTicketRequest,
  normalizeTransaction,
  MAX_COMPLAINT_LENGTH,
  MAX_TRANSACTIONS
};
