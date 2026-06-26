'use strict';

const { Router } = require('express');

const investigationRoutes = require('./investigationRoutes');
const healthRoutes = require('./healthRoutes');

const router = Router();

router.use('/', healthRoutes);
router.use('/api', investigationRoutes);
router.use('/api', healthRoutes);

module.exports = router;
