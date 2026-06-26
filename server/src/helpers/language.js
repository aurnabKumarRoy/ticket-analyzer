'use strict';

const BANGLA_UNICODE = /[\u0980-\u09FF]/;

const BANGLA_KEYWORDS = [
  'amar', 'amar account', 'taka', 'taka katse', 'taka katche',
  'taka kete', 'taka gaslo', 'taka jabe', 'dhoro', 'dhaar',
  'tokhon', 'keno', 'ki', 'keno holo', 'keteche', 'katse',
  'kete geche', 'paisa', 'poysha', 'bank theke', 'ekta', 'ekti',
  'transaction hoyeche', 'transaction hoyni', 'taka fire', 'taka ferot',
  'ferot', 'phir', 'parlam na', 'parini', 'customer care', 'amar card',
  'amar phone', 'ki korbo', 'kiser', 'taka aseni', 'taka aase ni',
  'balance aase ni', 'balance aseni', 'agent theke', 'cash in korechi'
];

const ENGLISH_KEYWORDS = [
  'the', 'this', 'that', 'please', 'help', 'money', 'account',
  'transaction', 'transfer', 'payment', 'refund', 'charge'
];

const detectLanguage = (text) => {
  const value = (text || '').trim();
  if (!value) return 'en';

  let banglaUnicodeCount = 0;
  for (const char of value) {
    if (BANGLA_UNICODE.test(char)) banglaUnicodeCount += 1;
  }
  if (banglaUnicodeCount >= 2) return 'bn';

  const lower = value.toLowerCase();
  let banglaTokenCount = 0;
  let englishTokenCount = 0;

  for (const token of BANGLA_KEYWORDS) {
    if (lower.includes(token)) banglaTokenCount += 1;
  }
  for (const token of ENGLISH_KEYWORDS) {
    if (lower.includes(token)) englishTokenCount += 1;
  }

  if (banglaTokenCount >= 2 && englishTokenCount >= 2) return 'mixed';
  if (banglaTokenCount >= 2) return 'bn';
  return 'en';
};

module.exports = { detectLanguage };
