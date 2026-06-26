'use strict';

/**
 * Base application error. All thrown errors should extend this so the
 * centralized error middleware can normalize responses safely.
 */
class AppError extends Error {
  constructor(message, statusCode = 500, code = 'app_error', details = undefined) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    if (details !== undefined) this.details = details;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message, details) {
    super(message, 400, 'validation_error', details);
  }
}

class BadRequestError extends AppError {
  constructor(message = 'Bad request', details) {
    super(message, 400, 'bad_request', details);
  }
}

class UpstreamError extends AppError {
  constructor(message = 'Upstream service error', details) {
    super(message, 502, 'upstream_error', details);
  }
}

class TimeoutError extends AppError {
  constructor(message = 'Upstream service timed out') {
    super(message, 504, 'upstream_timeout');
  }
}

module.exports = {
  AppError,
  ValidationError,
  BadRequestError,
  UpstreamError,
  TimeoutError
};