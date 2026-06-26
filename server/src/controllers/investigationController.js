'use strict';

const { validateAnalyzeTicketRequest } = require('../validators');
const { investigate } = require('../services/investigationService');
const { ok } = require('../utils/respond');

const postAnalyzeTicket = async (req, res) => {
  const validated = validateAnalyzeTicketRequest(req.body);
  const result = await investigate(validated);
  ok(res, result);
};

module.exports = { postAnalyzeTicket };
