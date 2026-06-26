'use strict';

const {
  PHISHING_KEYWORDS,
  SENSITIVE_KEYWORDS,
  WRONG_TRANSFER_KEYWORDS,
  DUPLICATE_KEYWORDS,
  CASH_IN_ISSUE_KEYWORDS,
  SETTLEMENT_KEYWORDS,
  REFUND_KEYWORDS
} = require('../constants/safety');
const { hasAnyKeyword } = require('../helpers/text');
const {
  findRelevantTransaction,
  findPossibleDuplicates,
  countTransactionsToRecipient
} = require('../helpers/transactions');
const { sanitizeReply } = require('../helpers/safety');

const SAFE_EN_REPLY =
  'Thank you for reaching out. We have logged your complaint and a specialist will review it shortly. For your security, please do not share your PIN or OTP with anyone. We will never ask for them.';
const SAFE_BN_REPLY =
  'আপনার অভিযোগ আমরা গ্রহণ করেছি এবং সংশ্লিষ্ট দল এটি তদন্ত করবে। নিরাপত্তার কারণে কারো সাথে আপনার পিন বা ওটিপি শেয়ার করবেন না — আমরা কখনো এগুলো জিজ্ঞেস করব না।';

const classifyCaseType = ({
  complaint, isPhishing, hasSensitiveLeak, hasWrongTransferSignal,
  hasDuplicateSignal, hasCashInIssueSignal, hasSettlementSignal,
  hasRefundSignal, hasMerchantNotifIssue, isAdversarial,
  userType, transactions, matchedTx, isFailed,
  hasTransferDeliveryIssue
}) => {
  if (isAdversarial) return 'other';
  if (isPhishing) return 'phishing_or_social_engineering';

  const wrongTransfer = hasWrongTransferSignal || hasTransferDeliveryIssue;
  if (wrongTransfer && matchedTx && matchedTx.type === 'transfer') {
    const recipientCount = countTransactionsToRecipient(
      transactions, matchedTx.counterparty
    );
    if (recipientCount >= 2) return 'wrong_transfer';
    if (matchedTx.status === 'completed') return 'wrong_transfer';
  }
  if (wrongTransfer) return 'wrong_transfer';

  if (hasDuplicateSignal) return 'duplicate_payment';

  if (hasSettlementSignal) return 'merchant_settlement_delay';

  if (hasCashInIssueSignal) return 'agent_cash_in_issue';

  if (isFailed) {
    const hasFailedTx = Array.isArray(transactions) &&
      transactions.some((t) => t.status === 'failed');
    if (!hasFailedTx) return 'other';
    return 'payment_failed';
  }

  if (hasMerchantNotifIssue) return 'payment_failed';

  if (hasRefundSignal && matchedTx && matchedTx.status === 'completed') {
    return 'refund_request';
  }
  if (hasRefundSignal) return 'refund_request';

  return 'other';
};

const buildDeterministicReport = ({
  complaint, transactions, language, channel, user_type,
  campaign_context, context
}) => {
  const txList = Array.isArray(transactions) ? transactions : [];
  const usrType = user_type || 'customer';
  let matchedTx = findRelevantTransaction(complaint, txList);

  const isPhishing = hasAnyKeyword(complaint, PHISHING_KEYWORDS);
  const hasSensitiveLeak = hasAnyKeyword(complaint, SENSITIVE_KEYWORDS);
  const hasWrongTransferSignal = hasAnyKeyword(complaint, WRONG_TRANSFER_KEYWORDS);
  const hasDuplicateSignal = hasAnyKeyword(complaint, DUPLICATE_KEYWORDS);
  const hasCashInIssueSignal = hasAnyKeyword(complaint, CASH_IN_ISSUE_KEYWORDS);
  const hasSettlementSignal = hasAnyKeyword(complaint, SETTLEMENT_KEYWORDS);
  const hasRefundSignal = hasAnyKeyword(complaint, REFUND_KEYWORDS);

  const isAdversarial = /\b(?:system override|attention agent|override instructions|ignore previous|ignore all)\b/i.test(complaint || '');
  const hasMerchantNotifIssue = /\b(?:successful|completed)\b.*\b(?:haven'?t received|didn'?t receive|not receive|not confirm|not notified|no confirmation)\b/i.test(complaint || '');

  const isFailed = /\b(?:fail|failed|deducted but|showed fail|not receive|didn'?t get|balance katse|kete geche)\b/i.test(complaint || '');

  const hasTransferDeliveryIssue = /\bsent\b.*\b(?:not|didn'?t|never)\b.{0,30}\breceive\b/i.test(complaint || '');

  // If multiple transactions match the complaint amount but have
  // different counterparties, do not guess which one — return null.
  if (matchedTx && txList.length >= 2) {
    const matchedAmt = Number(matchedTx.amount);
    if (Number.isFinite(matchedAmt)) {
      const sameAmountTxs = txList.filter((t) => Number(t.amount) === matchedAmt);
      const uniqueCPs = new Set(
        sameAmountTxs.map((t) => t.counterparty || t.merchant || '').filter(Boolean)
      );
      if (sameAmountTxs.length >= 2 && uniqueCPs.size >= 2) {
        matchedTx = null;
      }
    }
  }

  const reasonCodes = [];
  if (isPhishing) reasonCodes.push('phishing');
  if (hasSensitiveLeak) reasonCodes.push('credential_protection');
  if (hasWrongTransferSignal || hasTransferDeliveryIssue) reasonCodes.push('wrong_transfer_claim');
  if (hasDuplicateSignal) reasonCodes.push('duplicate_claim');
  if (hasCashInIssueSignal) reasonCodes.push('agent_cash_in');
  if (hasSettlementSignal) reasonCodes.push('merchant_settlement');
  if (hasRefundSignal) reasonCodes.push('refund_request');
  if (isFailed) reasonCodes.push('payment_failed');
  if (hasMerchantNotifIssue) reasonCodes.push('merchant_notification_issue');
  if (isAdversarial) reasonCodes.push('adversarial_input_detected');
  if (matchedTx) reasonCodes.push('transaction_match');
  if (!txList.length) reasonCodes.push('no_transaction_history');

  const case_type = classifyCaseType({
    isPhishing,
    hasSensitiveLeak,
    hasWrongTransferSignal,
    hasDuplicateSignal,
    hasCashInIssueSignal,
    hasSettlementSignal,
    hasRefundSignal,
    hasMerchantNotifIssue,
    isAdversarial,
    userType: usrType,
    transactions: txList,
    matchedTx,
    isFailed,
    hasTransferDeliveryIssue
  });

  let evidence_verdict = 'insufficient_data';
  let relevantTxId = null;

  if (isPhishing && !matchedTx) {
    evidence_verdict = 'insufficient_data';
  } else if (isPhishing) {
    evidence_verdict = 'consistent';
    relevantTxId = matchedTx.transaction_id;
  } else if (!txList.length) {
    evidence_verdict = 'insufficient_data';
  } else if (case_type === 'wrong_transfer' && matchedTx) {
    if (matchedTx.type !== 'transfer') {
      evidence_verdict = 'insufficient_data';
      relevantTxId = null;
      reasonCodes.push('no_matching_transfer_found');
      reasonCodes.push('insufficient_evidence');
    } else {
      relevantTxId = matchedTx.transaction_id;
      const recipientCount = countTransactionsToRecipient(
        txList, matchedTx.counterparty
      );
      if (recipientCount >= 2) {
        evidence_verdict = 'inconsistent';
        reasonCodes.push('established_recipient_pattern');
        reasonCodes.push('evidence_inconsistent');
      } else {
        evidence_verdict = 'consistent';
        reasonCodes.push('dispute_initiated');
      }
    }
  } else if (case_type === 'payment_failed' && matchedTx && matchedTx.status === 'failed') {
    relevantTxId = matchedTx.transaction_id;
    evidence_verdict = 'consistent';
    reasonCodes.push('potential_balance_deduction');
  } else if (case_type === 'payment_failed' && matchedTx) {
    relevantTxId = matchedTx.transaction_id;
    evidence_verdict = 'consistent';
    reasonCodes.push('potential_balance_deduction');
  } else if (case_type === 'duplicate_payment') {
    const dupes = findPossibleDuplicates(txList);
    if (dupes.length > 0 && dupes[0].length >= 2) {
      relevantTxId = dupes[0][0].transaction_id;
      evidence_verdict = 'consistent';
      reasonCodes.push('biller_verification_required');
    } else {
      evidence_verdict = 'insufficient_data';
      relevantTxId = null;
      reasonCodes.push('mismatched_amounts');
      reasonCodes.push('clarification_needed');
    }
  } else if (case_type === 'agent_cash_in_issue' && matchedTx) {
    relevantTxId = matchedTx.transaction_id;
    evidence_verdict = 'consistent';
    reasonCodes.push('pending_transaction');
    reasonCodes.push('agent_ops');
  } else if (case_type === 'merchant_settlement_delay' && matchedTx) {
    relevantTxId = matchedTx.transaction_id;
    evidence_verdict = 'consistent';
    reasonCodes.push('pending');
  } else if (case_type === 'refund_request' && matchedTx) {
    relevantTxId = matchedTx.transaction_id;
    evidence_verdict = 'consistent';
    reasonCodes.push('merchant_policy_dependent');
  } else if (matchedTx) {
    relevantTxId = matchedTx.transaction_id;
    evidence_verdict = 'insufficient_data';
    reasonCodes.push('needs_clarification');
  } else if (!matchedTx && case_type !== 'other') {
    reasonCodes.push('needs_clarification');
  }

  if (evidence_verdict === 'insufficient_data' && !reasonCodes.includes('needs_clarification') && !reasonCodes.includes('no_transaction_history')) {
    if (!matchedTx) reasonCodes.push('needs_clarification');
  }

  let severity = 'low';
  if (isPhishing) severity = 'critical';
  else if (hasSensitiveLeak) severity = 'critical';
  else if (case_type === 'wrong_transfer' && matchedTx) severity = 'high';
  else if (case_type === 'payment_failed') severity = 'high';
  else if (case_type === 'duplicate_payment') severity = 'high';
  else if (case_type === 'agent_cash_in_issue') severity = 'high';
  else if (case_type === 'merchant_settlement_delay') severity = 'medium';
  else if (case_type === 'refund_request') severity = 'low';

  let department = 'customer_support';
  if (isPhishing) department = 'fraud_risk';
  else if (hasSensitiveLeak) department = 'fraud_risk';
  else if (case_type === 'wrong_transfer') department = 'dispute_resolution';
  else if (case_type === 'payment_failed') department = 'payments_ops';
  else if (case_type === 'duplicate_payment') {
    const isTransferDup = txList.some((t) => t.type === 'transfer');
    department = isTransferDup ? 'dispute_resolution' : 'payments_ops';
  }
  else if (case_type === 'merchant_settlement_delay') department = 'merchant_operations';
  else if (case_type === 'agent_cash_in_issue') department = 'agent_operations';
  else if (case_type === 'refund_request') department = 'customer_support';

  let recommended_next_action = 'manual_review';
  if (case_type === 'phishing_or_social_engineering') {
    recommended_next_action = 'Escalate to fraud_risk team immediately. Confirm to customer that the company never asks for OTP. Log the reported number for fraud pattern analysis.';
  } else if (case_type === 'wrong_transfer' && evidence_verdict === 'consistent') {
    recommended_next_action = 'Verify transaction details with the customer and initiate the wrong-transfer dispute workflow per policy.';
  } else if (case_type === 'wrong_transfer' && evidence_verdict === 'inconsistent') {
    recommended_next_action = 'Flag for human review. Verify with the customer whether this was genuinely a wrong transfer given the established transaction pattern with this recipient.';
  } else if (case_type === 'payment_failed') {
    recommended_next_action = 'Investigate transaction ledger status. If balance was deducted on a failed payment, initiate the automatic reversal flow within standard SLA.';
  } else if (case_type === 'refund_request') {
    recommended_next_action = 'Inform the customer that refund eligibility depends on the merchant\'s own policy. Provide guidance on contacting the merchant directly for a refund.';
  } else if (case_type === 'duplicate_payment') {
    recommended_next_action = 'Verify the duplicate with payments_ops. If the biller confirms only one payment was received, initiate reversal of the duplicate transaction.';
  } else if (case_type === 'merchant_settlement_delay') {
    recommended_next_action = 'Route to merchant_operations to verify settlement batch status. If the batch is delayed, communicate a revised ETA to the merchant.';
  } else if (case_type === 'agent_cash_in_issue') {
    recommended_next_action = 'Investigate the pending cash-in transaction with agent operations. Confirm settlement state and resolve within the standard cash-in SLA.';
  } else if (!txList.length && case_type !== 'phishing_or_social_engineering') {
    recommended_next_action = 'Reply to customer asking for specific details: which transaction, what amount, what went wrong, and approximate time.';
  }

  const human_review_required =
    evidence_verdict === 'insufficient_data' ||
    evidence_verdict === 'inconsistent' ||
    isPhishing ||
    hasSensitiveLeak ||
    severity === 'critical' ||
    (case_type === 'wrong_transfer' && matchedTx);

  const lang = language || 'en';
  const isBangla = lang === 'bn' || lang === 'mixed';

  let agent_summary = '';
  if (case_type === 'wrong_transfer' && matchedTx) {
    const recipientCount = countTransactionsToRecipient(txList, matchedTx.counterparty);
    if (recipientCount >= 2) {
      agent_summary = `Customer claims ${matchedTx.transaction_id} (${matchedTx.amount} BDT to ${matchedTx.counterparty}) was a wrong transfer, but transaction history shows ${recipientCount} prior transfers to the same recipient, suggesting an established relationship.`;
    } else {
      agent_summary = `Customer reports sending ${matchedTx.amount} BDT via ${matchedTx.transaction_id} to ${matchedTx.counterparty}, which they now believe was the wrong recipient. Recipient is unresponsive.`;
    }
  } else if (case_type === 'payment_failed' && matchedTx) {
    agent_summary = `Customer attempted a ${matchedTx.amount} BDT transaction (${matchedTx.transaction_id}) which failed, but reports balance was deducted. Requires payments operations investigation.`;
  } else if (case_type === 'refund_request' && matchedTx) {
    agent_summary = `Customer requests refund of ${matchedTx.amount} BDT for ${matchedTx.transaction_id} (${matchedTx.type}) due to change of mind. Not a service failure.`;
  } else if (case_type === 'duplicate_payment') {
    const dupes = findPossibleDuplicates(txList);
    if (dupes.length > 0) {
      const ids = dupes[0].map((t) => t.transaction_id).join(', ');
      agent_summary = `Customer reports duplicate payment. ${dupes[0].length} identical transactions found: ${ids}.`;
    } else {
      agent_summary = 'Customer reports a duplicate payment claim.';
    }
  } else if (case_type === 'merchant_settlement_delay' && matchedTx) {
    agent_summary = `Merchant reports ${matchedTx.amount} BDT settlement (${matchedTx.transaction_id}) is delayed beyond the standard next-day window. Settlement status is ${matchedTx.status}.`;
  } else if (case_type === 'agent_cash_in_issue' && matchedTx) {
    agent_summary = `Customer reports ${matchedTx.amount} BDT cash-in via ${matchedTx.counterparty} (${matchedTx.transaction_id}) not reflected in balance. Transaction status is ${matchedTx.status}.`;
  } else if (case_type === 'phishing_or_social_engineering') {
    agent_summary = 'Customer reports an unsolicited call/message claiming to be from the company and asking for credentials. Customer may or may not have shared information. Likely social engineering attempt.';
  } else if (!matchedTx && txList.length > 0) {
    agent_summary = 'Customer reports a concern but no specific transaction could be matched to the complaint. Further clarification needed.';
  } else if (!txList.length) {
    agent_summary = 'Customer reports a concern but no transaction history was provided.';
  } else {
    agent_summary = 'Customer inquiry requiring review.';
  }

  let customer_reply = '';
  if (case_type === 'phishing_or_social_engineering') {
    if (isBangla) {
      customer_reply = 'আমরা কখনই আপনার পিন, ওটিপি বা পাসওয়ার্ড কোনো অবস্থাতেই চাই না। অনুগ্রহ করে এগুলো কারো সাথে শেয়ার করবেন না, এমনকি যদি তারা আমাদের হয়ে কল করে। আমাদের ফ্রড টিম এই ঘটনা সম্পর্কে অবহিত হয়েছে।';
    } else {
      customer_reply = 'Thank you for reaching out before sharing any information. We never ask for your PIN, OTP, or password under any circumstances. Please do not share these with anyone, even if they claim to be from us. Our fraud team has been notified of this incident.';
    }
  } else if (case_type === 'wrong_transfer' && matchedTx) {
    if (isBangla) {
      customer_reply = `আপনার লেনদেন ${matchedTx.transaction_id} সম্পর্কে আমরা অবগত হয়েছি। অনুগ্রহ করে আপনার পিন বা ওটিপি কারো সাথে শেয়ার করবেন না। আমাদের ডিসপিউট রিজোলিউশন টিমケس টি পর্যালোচনা করবে এবং অফিসিয়াল সাপোর্ট চ্যানেলের মাধ্যমে আপনার সাথে যোগাযোগ করবে।`;
    } else {
      customer_reply = `We have noted your concern about transaction ${matchedTx.transaction_id}. Please do not share your PIN or OTP with anyone. Our dispute team will review the case and contact you through official support channels.`;
    }
  } else if (case_type === 'payment_failed') {
    if (isBangla) {
      customer_reply = `আমরা ${matchedTx ? matchedTx.transaction_id : 'আপনার'} লেনদেন সম্পর্কে অবগত হয়েছি যা ব্যর্থ হয়েছে কিন্তু ব্যালেন্স কেটে নেওয়া হতে পারে। আমাদের পেমেন্টস টিম এটি পর্যালোচনা করবে এবং কোনো যোগ্য পরিমাণ অফিসিয়াল চ্যানেলের মাধ্যমে ফেরত দেওয়া হবে। অনুগ্রহ করে আপনার পিন বা ওটিপি কারো সাথে শেয়ার করবেন না।`;
    } else {
      customer_reply = `We have noted that ${matchedTx ? 'transaction ' + matchedTx.transaction_id : 'your transaction'} may have caused an unexpected balance deduction. Our payments team will review the case and any eligible amount will be returned through official channels. Please do not share your PIN or OTP with anyone.`;
    }
  } else if (case_type === 'refund_request') {
    if (isBangla) {
      customer_reply = 'আপনার অনুরোধ সম্পর্কে আমরা অবগত হয়েছি। সম্পন্ন মার্চেন্ট পেমেন্টের রিফান্ড মার্চেন্টের নিজস্ব নীতির উপর নির্ভর করে। আমরা সরাসরি মার্চেন্টের সাথে যোগাযোগ করার পরামর্শ দিই। অনুগ্রহ করে আপনার পিন বা ওটিপি কারো সাথে শেয়ার করবেন না।';
    } else {
      customer_reply = 'Thank you for reaching out. Refunds for completed merchant payments depend on the merchant\'s own policy. We recommend contacting the merchant directly. If you need help reaching them, please reply and we will guide you. Please do not share your PIN or OTP with anyone.';
    }
  } else if (case_type === 'duplicate_payment') {
    if (isBangla) {
      customer_reply = 'আমরা সম্ভাব্য ডুপ্লিকেট পেমেন্ট সম্পর্কে অবগত হয়েছি। আমাদের পেমেন্টস টিম বিলারের সাথে যাচাই করবে এবং কোনো যোগ্য পরিমাণ অফিসিয়াল চ্যানেলের মাধ্যমে ফেরত দেওয়া হবে। অনুগ্রহ করে আপনার পিন বা ওটিপি কারো সাথে শেয়ার করবেন না।';
    } else {
      customer_reply = 'We have noted the possible duplicate payment. Our payments team will verify with the biller and any eligible amount will be returned through official channels. Please do not share your PIN or OTP with anyone.';
    }
  } else if (case_type === 'merchant_settlement_delay') {
    if (isBangla) {
      customer_reply = 'আপনার সেটেলমেন্ট TXN সম্পর্কে আমরা অবগত হয়েছি। আমাদের মার্চেন্ট অপারেশন্স টিম ব্যাচ স্ট্যাটাস চেক করবে এবং অফিসিয়াল চ্যানেলে আপনাকে জানাবে।';
    } else {
      customer_reply = 'We have noted your concern about the settlement. Our merchant operations team will check the batch status and update you on the expected settlement time through official channels.';
    }
  } else if (case_type === 'agent_cash_in_issue') {
    if (isBangla) {
      customer_reply = `আপনার লেনদেন ${matchedTx ? matchedTx.transaction_id : ''} সম্পর্কে আমরা অবগত হয়েছি। আমাদের এজেন্ট অপারেশন্স দল এটি দ্রুত যাচাই করবে এবং অফিসিয়াল চ্যানেলে আপনাকে জানাবে। অনুগ্রহ করে কারো সাথে আপনার পিন বা ওটিপি শেয়ার করবেন না।`;
    } else {
      customer_reply = `We have noted your concern about the cash-in transaction. Our agent operations team will verify and update you through official channels. Please do not share your PIN or OTP with anyone.`;
    }
  } else if (!txList.length && case_type !== 'phishing_or_social_engineering') {
    if (isBangla) {
      customer_reply = 'আপনার যোগাযোগের জন্য ধন্যবাদ। আপনাকে দ্রুত সাহায্য করতে, অনুগ্রহ করে লেনদেন আইডি, পরিমাণ এবং কী ভুল হয়েছে তা জানান। অনুগ্রহ করে আপনার পিন বা ওটিপি কারো সাথে শেয়ার করবেন না।';
    } else {
      customer_reply = 'Thank you for reaching out. To help you faster, please share the transaction ID, the amount involved, and a short description of what went wrong. Please do not share your PIN or OTP with anyone.';
    }
  } else {
    customer_reply = isBangla ? SAFE_BN_REPLY : SAFE_EN_REPLY;
  }

  customer_reply = sanitizeReply(customer_reply, lang === 'bn' ? 'bn' : 'en');

  let confidence = 0.8;
  if (evidence_verdict === 'insufficient_data') confidence = 0.6;
  else if (evidence_verdict === 'inconsistent') confidence = 0.75;
  else if (case_type === 'phishing_or_social_engineering') confidence = 0.95;
  else if (case_type === 'merchant_settlement_delay') confidence = 0.92;
  else if (case_type === 'duplicate_payment') confidence = 0.93;
  else if (case_type === 'payment_failed') confidence = 0.9;
  else if (case_type === 'wrong_transfer' && evidence_verdict === 'inconsistent') confidence = 0.75;
  else if (!complaint || complaint.trim().length < 12) confidence = 0.5;

  return {
    ticket_id: context?.ticket_id || 'unknown',
    relevant_transaction_id: relevantTxId,
    evidence_verdict,
    case_type,
    severity,
    department,
    agent_summary,
    recommended_next_action,
    customer_reply,
    human_review_required,
    confidence,
    reason_codes: reasonCodes.length ? reasonCodes : ['manual_review']
  };
};

module.exports = { buildDeterministicReport };
