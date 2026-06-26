'use strict';

const normalizeText = (text) => {
  if (typeof text !== 'string') return '';
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[।॥,?!.;:""''\-()\[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const keywordCount = (text, keywords) => {
  const haystack = ` ${normalizeText(text)} `;
  let count = 0;
  for (const keyword of keywords) {
    const needle = ` ${normalizeText(keyword)} `;
    if (!needle.trim()) continue;
    let index = haystack.indexOf(needle);
    while (index !== -1) {
      count += 1;
      index = haystack.indexOf(needle, index + needle.length);
    }
  }
  return count;
};

const hasAnyKeyword = (text, keywords) => keywordCount(text, keywords) > 0;

module.exports = { normalizeText, keywordCount, hasAnyKeyword };
