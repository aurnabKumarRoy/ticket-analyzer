'use strict';

const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { postAnalyzeTicket } = require('../controllers/investigationController');

const router = Router();

router.post('/analyze-ticket', asyncHandler(postAnalyzeTicket));

module.exports = router;
