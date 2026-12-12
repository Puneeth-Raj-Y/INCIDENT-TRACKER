const express = require('express');
const statsController = require('../controllers/stats.controller');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

// Route: GET /stats (mounted at /api in app.js)
router.get('/', asyncHandler(statsController.getStats));

module.exports = router;