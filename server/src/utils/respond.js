'use strict';

/**
 * Response envelope helpers.
 *
 *   Success:  { "success": true,  "data":  <payload> }
 *   Failure:  { "success": false, "error": { code, message, details? } }
 *
 * Always go through `ok` / `fail` — don't hand-roll `{ success, ... }`.
 */

const ok = (res, data) => {
  res.status(200).json({ success: true, data });
};

const fail = (res, code, message, statusCode = 500, details) => {
  const body = { success: false, error: { code, message } };
  if (details !== undefined) body.error.details = details;
  res.status(statusCode).json(body);
};

module.exports = { ok, fail };
