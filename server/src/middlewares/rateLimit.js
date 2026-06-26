'use strict';

const rateLimit = require('express-rate-limit');
const config = require('../config');
const { fail } = require('../utils/respond');

const apiLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    fail(res, 'rate_limited', 'Too many requests, please try again shortly.', 429);
  }
});

module.exports = apiLimiter;