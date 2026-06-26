'use strict';

/**
 * Lightweight structured logger. Redacts secret-looking fields and emits
 * JSON lines in production, readable form in development.
 */

const config = require('../config');

const isProd = config.env === 'production';

const safeStringify = (value) => {
  const seen = new WeakSet();
  return JSON.stringify(value, (key, val) => {
    if (key && /key|token|secret|password|authorization/i.test(key)) {
      return '[REDACTED]';
    }
    if (typeof val === 'object' && val !== null) {
      if (seen.has(val)) return '[Circular]';
      seen.add(val);
    }
    return val;
  });
};

const format = (level, message, meta) => {
  const entry = { level, time: new Date().toISOString(), message };
  if (meta !== undefined) entry.meta = meta;
  return isProd ? safeStringify(entry) : `${entry.time} [${level}] ${message} ${meta ? safeStringify(meta) : ''}`;
};

const logger = Object.freeze({
  info: (msg, meta) => console.log(format('info', msg, meta)),
  warn: (msg, meta) => console.warn(format('warn', msg, meta)),
  error: (msg, meta) => console.error(format('error', msg, meta)),
  debug: (msg, meta) => {
    if (!isProd) console.log(format('debug', msg, meta));
  }
});

module.exports = logger;