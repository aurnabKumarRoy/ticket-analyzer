'use strict';

/**
 * Robust JSON utilities. AI output sometimes wraps JSON in code fences,
 * includes preamble text, or truncates. These helpers attempt recovery.
 */

const stripCodeFences = (text) => {
  if (typeof text !== 'string') return '';
  return text
    .replace(/^\uFEFF/, '')
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();
};

const findFirstJsonObject = (text) => {
  if (typeof text !== 'string' || text.length === 0) return null;
  const stripped = stripCodeFences(text);
  const start = stripped.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < stripped.length; i += 1) {
    const char = stripped[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (char === '\\') {
      escape = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        return stripped.slice(start, i + 1);
      }
    }
  }
  return null;
};

const tryParseJson = (text) => {
  if (typeof text !== 'string') return null;
  try {
    return JSON.parse(text);
  } catch (_) {
    const candidate = findFirstJsonObject(text);
    if (!candidate) return null;
    try {
      return JSON.parse(candidate);
    } catch (_) {
      return null;
    }
  }
};

const safeJsonStringify = (value, fallback = '{}') => {
  try {
    return JSON.stringify(value);
  } catch (_) {
    return fallback;
  }
};

module.exports = {
  stripCodeFences,
  findFirstJsonObject,
  tryParseJson,
  safeJsonStringify
};