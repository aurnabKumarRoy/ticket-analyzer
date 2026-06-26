'use strict';

const { AppError } = require('../errors/AppError');
const logger = require('../utils/logger');
const { fail } = require('../utils/respond');

const STATUS_BY_CODE = {
  validation_error: 400,
  bad_request: 400,
  upstream_error: 502,
  upstream_timeout: 504,
  rate_limited: 429
};

const notFoundHandler = (req, res) => {
  fail(res, 'not_found', `Route ${req.method} ${req.originalUrl} not found.`, 404);
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (err instanceof SyntaxError && 'body' in err) {
    return fail(res, 'invalid_json', 'Request body contains invalid JSON.', 400);
  }

  if (err instanceof AppError) {
    return fail(res, err.code, err.message, err.statusCode, err.details);
  }

  const status = STATUS_BY_CODE[err.code] || 500;
  logger.error('Unhandled error', { message: err.message, code: err.code });

  const code = err.code || 'internal_error';
  const message = status === 500
    ? 'An unexpected error occurred. Please try again shortly.'
    : (err.message || 'Request failed.');

  return fail(res, code, message, status);
};

module.exports = { errorHandler, notFoundHandler };