'use strict';

const config = require('../config');
const logger = require('../utils/logger');
const { detectLanguage } = require('../helpers/language');
const { sanitizeReply } = require('../helpers/safety');
const { findRelevantTransaction, findPossibleDuplicates } = require('../helpers/transactions');
const { callLlm, hasCredentials, validateAnalyzeOutput } = require('../ai');
const { SYSTEM_PROMPT, buildUserPrompt } = require('../prompts');
const { buildDeterministicReport } = require('./heuristicInvestigator');

const MAX_RETRIES = 1;

const buildRepairPrompt = (rawContent, parseErrors) => `
Your previous response did not match the required JSON schema.

Errors:
${JSON.stringify(parseErrors, null, 2)}

Previous output:
${rawContent}

Re-emit ONLY a single valid JSON object that satisfies the schema described in the system prompt. Do not include any other text.`;

const tryParseAndValidate = (content) => {
  if (!content) return { ok: false, errors: ['empty content'] };
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch (_) {
    return { ok: false, errors: ['invalid JSON'] };
  }
  const result = validateAnalyzeOutput(parsed);
  return result;
};

const runLlmInvestigation = async ({
  complaint, transactions, language, channel, user_type,
  campaign_context, ticket_id, context
}) => {
  const userPrompt = buildUserPrompt({
    complaint, transactions, language, channel, user_type,
    campaign_context, context
  });
  let lastContent = null;
  let lastErrors = ['no response'];

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const isRepair = attempt > 0;
    const prompt = isRepair ? buildRepairPrompt(lastContent, lastErrors) : userPrompt;
    const { content, parsed } = await callLlm({
      systemPrompt: SYSTEM_PROMPT,
      userPrompt: prompt,
      temperature: isRepair ? 0 : 0.2
    });
    lastContent = content;

    const validation = parsed
      ? validateAnalyzeOutput(parsed)
      : tryParseAndValidate(content);

    if (validation.ok) return validation.value;

    lastErrors = validation.errors;
    logger.warn('LLM output failed validation', { attempt, errors: lastErrors });
  }

  return null;
};

const investigate = async ({
  ticket_id, complaint, language: langInput, channel, user_type,
  campaign_context, transaction_history: txHistory, metadata
}) => {
  const detectedLanguage = detectLanguage(complaint);
  const language = langInput || detectedLanguage;
  const transactions = Array.isArray(txHistory) ? txHistory : [];
  const relevantTx = findRelevantTransaction(complaint, transactions);

  const context = {
    ticket_id,
    detected_language: language,
    transaction_history_size: transactions.length,
    matched_transaction: relevantTx || null,
    note: 'The complaint and transaction history have been pre-analyzed.'
  };

  let report = null;

  if (hasCredentials()) {
    try {
      report = await runLlmInvestigation({
        complaint, transactions, language, channel, user_type,
        campaign_context, ticket_id, context
      });
    } catch (err) {
      logger.error('LLM investigation failed', { message: err.message });
      report = null;
    }
  }

  // The public contract guarantees `confidence` and `reason_codes` are
  // always present. The LLM doesn't always emit them, so we always run
  // the cheap heuristic baseline and backfill when the LLM is silent.
  // (For the LLM path the heuristic is only used for those two fields —
  // verdict / case / severity / department still come from the LLM.)
  const heuristic = buildDeterministicReport({
    complaint, transactions, language, channel,
    user_type: user_type || 'customer', campaign_context, context
  });

  if (!report) {
    report = heuristic;
  } else {
    report.customer_reply = sanitizeReply(report.customer_reply, language === 'bn' ? 'bn' : 'en');
    if (typeof report.confidence !== 'number' || !Number.isFinite(report.confidence)) {
      report.confidence = heuristic.confidence;
    }
    if (!Array.isArray(report.reason_codes) || report.reason_codes.length === 0) {
      report.reason_codes = heuristic.reason_codes;
    }
  }

  const confidence = typeof report.confidence === 'number' && Number.isFinite(report.confidence)
    ? Number(report.confidence.toFixed(2))
    : null;
  const reasonCodes = Array.isArray(report.reason_codes) && report.reason_codes.length
    ? report.reason_codes.slice()
    : [];

  return {
    ticket_id: report.ticket_id,
    relevant_transaction_id: report.relevant_transaction_id || null,
    evidence_verdict: report.evidence_verdict,
    case_type: report.case_type,
    severity: report.severity,
    department: report.department,
    agent_summary: report.agent_summary,
    recommended_next_action: report.recommended_next_action,
    customer_reply: report.customer_reply,
    human_review_required: Boolean(report.human_review_required),
    confidence,
    reason_codes: reasonCodes
  };
};

module.exports = { investigate };
