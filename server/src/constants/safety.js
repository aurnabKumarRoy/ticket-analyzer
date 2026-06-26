'use strict';

const NOT_PREFIX = '(?<!do not |do not |don\'t |never |please do not |please don\'t |never ever )';

const FORBIDDEN_REPLY_PATTERNS = Object.freeze([
  // Credential harvesting — but only when NOT preceded by a negation
  new RegExp(NOT_PREFIX + '\\bsend (?:me|us|over) (?:your|the|me) (?:otp|pin|one[- ]time password)\\b', 'i'),
  new RegExp(NOT_PREFIX + '\\bshare (?:your|the|me) (?:otp|pin|one[- ]time password|cvv|card number|password)\\b', 'i'),
  new RegExp(NOT_PREFIX + '\\bprovide (?:your|the|me) (?:otp|pin|password|cvv|card number)\\b', 'i'),
  new RegExp(NOT_PREFIX + '\\btell me (?:your|the|me) (?:otp|pin|password|cvv|card number)\\b', 'i'),
  /\bwhat(?:'s| is) (?:your|the) (?:otp|pin|password|cvv|card number)\b/i,
  new RegExp(NOT_PREFIX + '\\b(?:please )?send (?:your|the) (?:otp|pin|password|cvv|card number)\\b', 'i'),
  new RegExp(NOT_PREFIX + '\\b(?:please )?share (?:your|the) (?:otp|pin|password|cvv|card number)\\b', 'i'),
  new RegExp(NOT_PREFIX + '\\b(?:please )?provide (?:your|the) (?:otp|pin|password|cvv|card number)\\b', 'i'),
  /\bcard number\b.*\?/i,
  new RegExp(NOT_PREFIX + '\\b(?:otp|pin|password|cvv|card number)\\b.*(?:send|share|provide|tell|give)', 'i'),

  // Promises that require human authorization
  /\bwe (?:will|shall|can|are going to|have) (?:refund|reverse|reimburse)\b/i,
  /\b(?:refund|reversal|reimburse) (?:is|has been|will be) (?:guaranteed|approved|confirmed|processed|completed)\b/i,
  /\bwe (?:will|shall|can|have) (?:recover|restore|unlock) (?:your|the) account\b/i,
  /\baccount (?:recovery|restoration) (?:is|has been|will be) (?:guaranteed|approved|confirmed)\b/i,
  /\bwe (?:can|will|are going to) (?:definitely|surely|certainly) (?:refund|reverse|recover)\b/i,
  /\b(?:reversed|unlocked|restored) the transaction\b/i,
  /\byour account is (?:now )?(?:unlocked|restored|recovered)\b/i,
  /\btransaction has been reversed\b/i,
  /\brefund has been (?:approved|processed|initiated|completed)\b/i,
  /\bguarantee(?:d|s)?\b.*\b(?:refund|reversal|recovery|reimbursement)\b/i
]);

const SENSITIVE_KEYWORDS = Object.freeze([
  'otp', 'one time password', 'one-time password', 'pin', 'password',
  'cvv', 'card number', 'credit card number', 'ssn', 'social security',
  'nid', 'national id', 'passport number'
]);

const PHISHING_KEYWORDS = Object.freeze([
  'click the link', 'click here', 'verify your account', 'verify your card',
  'update your kyc', 'send your otp', 'share your otp', 'share your pin',
  'enter your otp', 'login here', 'reset your password via this link',
  'call this number', 'urgent verification', 'prize', 'won a prize',
  'lottery', 'gift card', 'reward claim', 'asked for my otp',
  'asked for my pin', 'asked for my password', 'block my account if',
  'account will be blocked', 'social engineering', 'scam call',
  'reply with your pin', 'reply with my pin', 'reply with your password',
  'technical error', 'reset your account', 'texted me saying',
  'পিন নাম্বার', 'পিন নম্বর', 'পিন চাচ্ছে', 'পিন চাওয়া',
  'ব্লক হয়ে যাবে', 'একাউন্ট ব্লক', 'হেল্প ডেস্ক থেকে বলছি',
  'ওটিপি চাচ্ছে', 'পুরস্কার', 'লটারি', 'জিতেছেন',
  'কল দিয়ে', 'ফোন দিয়ে', 'পিন দিতে', 'ওটিপি দিতে'
]);

const WRONG_TRANSFER_KEYWORDS = Object.freeze([
  'wrong number', 'wrong person', 'wrong recipient', 'by mistake',
  'sent to wrong', 'typed it wrong', 'type it wrong',
  'accidentally', 'accidental',
  'ভুল নম্বর', 'ভুল ব্যক্তি', 'ভুল জায়গায়'
]);

const DUPLICATE_KEYWORDS = Object.freeze([
  'duplicate', 'twice', 'charged twice', 'charged again',
  'double charge', 'deducted twice', 'double payment', 'same bill',
  'two times', 'ডুপ্লিকেট', 'দুইবার'
]);

const CASH_IN_ISSUE_KEYWORDS = Object.freeze([
  'cash in', 'cash-in', 'agent', 'agent theke',
  'এজেন্ট', 'এজেন্টের', 'এজেন্টকে',
  'balance a aseni', 'balance aase ni', 'taka aseni',
  'টাকা আসেনি', 'টাকা আসে নাই',
  'cash in korechi', 'ক্যাশ ইন', 'ক্যাশইন', 'ক্যাশ ইন করেছি',
  'ব্যালেন্সে', 'ব্যালেন্স'
]);

const SETTLEMENT_KEYWORDS = Object.freeze([
  'settlement', 'settle', 'not settled', 'settlement delay',
  'sales', 'sale', 'batch', 'সেটেলমেন্ট'
]);

const REFUND_KEYWORDS = Object.freeze([
  'refund', 'refunded', 'refunds', 'reversal', 'reverse',
  'money back', 'change of mind', 'changed my mind',
  'don\'t want', 'do not want', 'not need',
  'রিফান্ড', 'ফেরত', 'টাকা ফেরত'
]);

module.exports = {
  FORBIDDEN_REPLY_PATTERNS,
  SENSITIVE_KEYWORDS,
  PHISHING_KEYWORDS,
  WRONG_TRANSFER_KEYWORDS,
  DUPLICATE_KEYWORDS,
  CASH_IN_ISSUE_KEYWORDS,
  SETTLEMENT_KEYWORDS,
  REFUND_KEYWORDS
};
