'use strict';

const LANGUAGES = Object.freeze(['en', 'bn', 'mixed']);
const CHANNELS = Object.freeze(['in_app_chat', 'call_center', 'email', 'merchant_portal', 'field_agent']);
const USER_TYPES = Object.freeze(['customer', 'merchant', 'agent', 'unknown']);
const TRANSACTION_TYPES = Object.freeze(['transfer', 'payment', 'cash_in', 'cash_out', 'settlement', 'refund']);
const TRANSACTION_STATUSES = Object.freeze(['completed', 'failed', 'pending', 'reversed']);

const EVIDENCE_VERDICTS = Object.freeze(['consistent', 'inconsistent', 'insufficient_data']);

const CASE_TYPES = Object.freeze([
  'wrong_transfer',
  'payment_failed',
  'refund_request',
  'duplicate_payment',
  'merchant_settlement_delay',
  'agent_cash_in_issue',
  'phishing_or_social_engineering',
  'other'
]);

const SEVERITIES = Object.freeze(['low', 'medium', 'high', 'critical']);

const DEPARTMENTS = Object.freeze([
  'customer_support',
  'dispute_resolution',
  'payments_ops',
  'merchant_operations',
  'agent_operations',
  'fraud_risk'
]);

module.exports = {
  LANGUAGES,
  CHANNELS,
  USER_TYPES,
  TRANSACTION_TYPES,
  TRANSACTION_STATUSES,
  EVIDENCE_VERDICTS,
  CASE_TYPES,
  SEVERITIES,
  DEPARTMENTS
};
