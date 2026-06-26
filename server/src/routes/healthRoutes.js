'use strict';

const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { getHealth } = require('../controllers/healthController');

const router = Router();

router.get('/', asyncHandler(getHealth));
router.get('/health', asyncHandler(getHealth));

module.exports = router;