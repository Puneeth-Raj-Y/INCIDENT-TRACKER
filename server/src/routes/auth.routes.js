const express = require('express');
const authController = require('../controllers/auth.controller');
const {
  validateRegister,
  validateRequestOtp,
  validateVerifyOtp,
} = require('../middleware/validateAuth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

// Routes (no business logic here — only wiring)
// Mounted at /api/auth in app.js
router.post('/register', validateRegister, asyncHandler(authController.register));
router.post('/request-otp', validateRequestOtp, asyncHandler(authController.requestOtp));
router.post('/verify-otp', validateVerifyOtp, asyncHandler(authController.verifyOtp));
router.get('/login-log', asyncHandler(authController.loginLog));

module.exports = router;