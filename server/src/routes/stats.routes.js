const express = require('express');
const statsController = require('../controllers/stats.controller');
const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

// E2 (redo): stats require a valid JWT (router-level).
router.use(requireAuth);

// Route: GET / (mounted at /api/stats in app.js)
router.get('/', asyncHandler(statsController.getStats));

module.exports = router;
