const express = require('express');
const { getHealth } = require('../controllers/health.controller');

const router = express.Router();

// Route path is relative to where this router is mounted (e.g. /api).
router.get('/', getHealth);

module.exports = router;
