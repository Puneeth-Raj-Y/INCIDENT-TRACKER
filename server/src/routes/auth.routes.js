const express = require('express');
const authController = require('../controllers/auth.controller');
const {
  validateRegister,
  validateRequestOtp,
  validateVerifyOtp,
} = require('../middleware/validateAuth');
const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

// Routes (no business logic here — only wiring)
// Mounted at /api/auth in app.js
router.post('/register', validateRegister, asyncHandler(authController.register));
router.post('/request-otp', validateRequestOtp, asyncHandler(authController.requestOtp));
router.post('/verify-otp', validateVerifyOtp, asyncHandler(authController.verifyOtp));
// Protected (E2 redo): login-log lists all accounts; /me returns the caller's id.
router.get('/login-log', requireAuth, asyncHandler(authController.loginLog));
router.get('/me', requireAuth, asyncHandler(authController.getMe));

module.exports = router;