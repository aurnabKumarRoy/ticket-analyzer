'use strict';

const {
  EVIDENCE_VERDICTS,
  CASE_TYPES,
  SEVERITIES,
  DEPARTMENTS
} = require('../constants/enums');

const isString = (v) => typeof v === 'string';
const isArray = (v) => Array.isArray(v);
const isBool = (v) => typeof v === 'boolean';

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj || {}, key);

const validateAnalyzeOutput = (output) => {
  const errors = [];
  if (!output || typeof output !== 'object' || isArray(output)) {
    return { ok: false, errors: ['output must be a JSON object'] };
  }

  const required = [
    'ticket_id',
    'evidence_verdict',
    'case_type',
    'severity',
    'department',
    'agent_summary',
    'recommended_next_action',
    'customer_reply',
    'human_review_required'
  ];

  for (const key of required) {
    if (!hasOwn(output, key)) errors.push(`missing field: ${key}`);
  }
  if (errors.length) return { ok: false, errors };

  if (!isString(output.ticket_id) || !output.ticket_id.trim()) errors.push('invalid ticket_id');
  if (!EVIDENCE_VERDICTS.includes(output.evidence_verdict)) errors.push('invalid evidence_verdict');
  if (!CASE_TYPES.includes(output.case_type)) errors.push('invalid case_type');
  if (!SEVERITIES.includes(output.severity)) errors.push('invalid severity');
  if (!DEPARTMENTS.includes(output.department)) errors.push('invalid department');
  if (!isString(output.agent_summary) || !output.agent_summary.trim()) errors.push('invalid agent_summary');
  if (!isString(output.recommended_next_action) || !output.recommended_next_action.trim()) errors.push('invalid recommended_next_action');
  if (!isString(output.customer_reply) || !output.customer_reply.trim()) errors.push('invalid customer_reply');
  if (!isBool(output.human_review_required)) errors.push('invalid human_review_required');

  if (hasOwn(output, 'relevant_transaction_id')) {
    if (output.relevant_transaction_id !== null && !isString(output.relevant_transaction_id)) {
      errors.push('invalid relevant_transaction_id');
    }
  }

  if (errors.length) return { ok: false, errors };
  return { ok: true, value: output };
};

module.exports = { validateAnalyzeOutput };
