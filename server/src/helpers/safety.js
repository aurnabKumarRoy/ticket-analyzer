'use strict';

const { FORBIDDEN_REPLY_PATTERNS } = require('../constants/safety');

const containsForbiddenContent = (text) => {
  if (typeof text !== 'string' || !text) return false;
  return FORBIDDEN_REPLY_PATTERNS.some((pattern) => pattern.test(text));
};

/**
 * Mojibake / garbled-script detection.
 *
 * Some LLM outputs contain corrupted Unicode for non-Latin scripts (e.g.
 * "কেস্ত এনুসন্ধ আলু করুন" instead of a real Bengali sentence). The text
 * is technically a string of Bengali code points but does not decode to
 * readable Bengali. We refuse to ship that to a customer and fall back
 * to the vetted template.
 */

const BANGLA_RANGE = /[\u0980-\u09FF]/;
const BANGLA_HALANT = '\u09CD';
const LATIN_LETTER = /[A-Za-z]/;

/**
 * A Bangla reply is "garbled" if any of:
 *   1. Halant (্) directly followed by an ASCII letter — real Bengali
 *      never sandwiches halant with Latin letters.
 *   2. More than 30% of its characters are Latin letters (transliteration
 *      leaked into a Bangla reply).
 *   3. Three or more halants in a row with no following joiner / letter
 *      (broken conjunct chain).
 */
const isGarbledBangla = (text) => {
  if (typeof text !== 'string' || text.length < 4) return false;
  if (!BANGLA_RANGE.test(text)) return false;

  if (/্[A-Za-z]/.test(text) || /[A-Za-z]্/.test(text)) return true;

  let latin = 0;
  let total = 0;
  for (const ch of text) {
    total += 1;
    if (LATIN_LETTER.test(ch)) latin += 1;
  }
  if (total > 0 && latin / total > 0.3) return true;

  if (/্্্/.test(text)) return true;

  return false;
};

/**
 * Heuristic for garbled English (rare, but possible if the model goes
 * off the rails). A reply is "garbled English" if it's long enough and
 * contains no vowels at all (pure consonant salad). Kept conservative.
 */
const isGarbledEnglish = (text) => {
  if (typeof text !== 'string' || text.length < 20) return false;
  return !/[aeiouyAEIOUY]/.test(text);
};

const SAFE_FALLBACK_REPLY =
  "Thank you for reaching out. We have logged your complaint and a specialist will review it shortly. For your security, please do not share your PIN or OTP with anyone. We will never ask for them.";

const BANGLA_FALLBACK_REPLY =
  "সহায়তা কেন্দ্রে যোগাযোগ করার জন্য ধন্যবাদ। আপনার অভিযোগ গ্রহণ করা হয়েছে এবং একজন বিশেষজ্ঞ শীঘ্রই এটি পর্যালোচনা করবেন। আপনার নিরাপত্তার জন্য, অনুগ্রহ করে কারো সাথে আপনার পিন বা ওটিপি শেয়ার করবেন না। আমরা কখনো এগুলো জিজ্ঞেস করব না।";

const safeReplace = (text, language = 'en') => {
  if (language === 'bn') return BANGLA_FALLBACK_REPLY;
  return SAFE_FALLBACK_REPLY;
};

const sanitizeReply = (text, language = 'en') => {
  if (typeof text !== 'string' || !text.trim()) return safeReplace('', language);

  if (language === 'bn') {
    if (isGarbledBangla(text)) return safeReplace(text, 'bn');
  } else {
    if (isGarbledEnglish(text)) return safeReplace(text, 'en');
  }

  if (containsForbiddenContent(text)) return safeReplace(text, language);
  return text.trim();
};

module.exports = {
  containsForbiddenContent,
  isGarbledBangla,
  isGarbledEnglish,
  sanitizeReply,
  SAFE_FALLBACK_REPLY,
  BANGLA_FALLBACK_REPLY
};
