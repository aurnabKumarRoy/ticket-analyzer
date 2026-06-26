'use strict';

const config = require('../config');

const getHealth = (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      service: 'complaint-investigator-api',
      env: config.env,
      llm: {
        configured: Boolean(config.llm.apiKey),
        model: config.llm.model
      },
      time: new Date().toISOString()
    }
  });
};

module.exports = { getHealth };