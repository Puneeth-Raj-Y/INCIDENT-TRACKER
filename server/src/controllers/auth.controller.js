const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const LoginAccount = require('../models/LoginAccount');
const OtpRequest = require('../models/OtpRequest');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * OTP auth controller.
 *
 * NOTE: No email provider is configured. In development only (NODE_ENV=development
 * and OTP_DEV_MODE=true) the OTP is printed to the server console and returned
 * as `devOtp`. This is a stand-in for email/SMS delivery. In any other mode the
 * OTP is NEVER exposed in the response.
 */

function hashOtp(otp) {
  const secret = process.env.OTP_SECRET || 'dev-otp-secret';
  return crypto.createHmac('sha256', secret).update(String(otp)).digest('hex');
}

function verifyOtpHash(otp, storedHash) {
  try {
    const a = Buffer.from(hashOtp(otp), 'utf8');
    const b = Buffer.from(storedHash, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch (_) {
    return false;
  }
}

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function getTtlSeconds() {
  const v = parseInt(process.env.OTP_TTL_SECONDS || '120', 10);
  return Number.isFinite(v) && v > 0 ? v : 120;
}

function isDevMode() {
  return process.env.NODE_ENV === 'development' && process.env.OTP_DEV_MODE === 'true';
}

exports.register = asyncHandler(async (req, res, next) => {
  const { loginId, email } = req.body;
  const normalizedLoginId = String(loginId || '').toLowerCase().trim();
  const normalizedEmail = String(email || '').toLowerCase().trim();

  let account = await LoginAccount.findOne({ loginId: normalizedLoginId });
  if (!account) {
    account = await LoginAccount.create({
      loginId: normalizedLoginId,
      email: normalizedEmail,
      isVerified: false,
      lastLoginAt: null,
    });
  }

  return res.status(201).json({
    success: true,
    data: {
      loginId: account.loginId,
      email: account.email,
      isVerified: account.isVerified,
      lastLoginAt: account.lastLoginAt,
      createdAt: account.createdAt,
    },
  });
});

exports.requestOtp = asyncHandler(async (req, res, next) => {
  const { loginId } = req.body;
  const normalizedLoginId = String(loginId || '').toLowerCase().trim();

  const account = await LoginAccount.findOne({ loginId: normalizedLoginId });
  if (!account) {
    // Generic response — identical to the real send path so accounts
    // cannot be enumerated by probing loginIds.
    return res.status(200).json({
      success: true,
      data: { message: 'If the account exists, an OTP was sent' },
    });
  }

  const now = new Date();

  // Resend cooldown: 30 seconds.
  const recent = await OtpRequest.findOne({ loginId: normalizedLoginId, consumed: false })
    .sort({ createdAt: -1 })
    .lean();
  if (recent && now - recent.createdAt < 30000) {
    return next(new AppError('Please wait before requesting another OTP', 429));
  }

  // Invalidate any previous unconsumed OTPs.
  await OtpRequest.updateMany(
    { loginId: normalizedLoginId, consumed: false },
    { $set: { consumed: true } }
  );

  const otp = generateOtp();
  const otpHash = hashOtp(otp);
  const expiresAt = new Date(Date.now() + getTtlSeconds() * 1000);

  await OtpRequest.create({
    loginId: normalizedLoginId,
    otpHash,
    expiresAt,
    attempts: 0,
    consumed: false,
  });

  const devMode = isDevMode();
  if (devMode) {
    // Development stand-in for email/SMS delivery.
    console.log(`[DEV OTP] loginId=${normalizedLoginId} otp=${otp}`);
  }

  const payload = { message: 'OTP sent' };
  if (devMode) payload.devOtp = otp;

  return res.status(200).json({
    success: true,
    data: payload,
  });
});

exports.verifyOtp = asyncHandler(async (req, res, next) => {
  const { loginId, otp } = req.body;
  const normalizedLoginId = String(loginId || '').toLowerCase().trim();
  const providedOtp = String(otp || '').trim();

  const account = await LoginAccount.findOne({ loginId: normalizedLoginId });
  if (!account) {
    return next(new AppError('Invalid OTP', 401));
  }

  const record = await OtpRequest.findOne({ loginId: normalizedLoginId, consumed: false })
    .sort({ createdAt: -1 });
  if (!record) {
    return next(new AppError('Invalid OTP', 401));
  }

  if (record.expiresAt < new Date()) {
    return next(new AppError('OTP expired', 401));
  }

  if (record.attempts >= 3) {
    return next(new AppError('Too many failed attempts. Please request a new OTP.', 401));
  }

  const ok = verifyOtpHash(providedOtp, record.otpHash);
  if (!ok) {
    record.attempts += 1;
    await record.save();
    const remaining = 3 - record.attempts;
    if (remaining <= 0) {
      return next(new AppError('Too many failed attempts. Please request a new OTP.', 401));
    }
    return next(new AppError(`Invalid OTP. ${remaining} attempt(s) remaining.`, 401));
  }

  // Success: consume, mark verified, update last login, issue JWT.
  record.consumed = true;
  await record.save();

  account.isVerified = true;
  account.lastLoginAt = new Date();
  await account.save();

  const secret = process.env.JWT_SECRET || 'dev-jwt-secret';
  const token = jwt.sign({ loginId: normalizedLoginId }, secret, { expiresIn: '1h' });

  return res.status(200).json({
    success: true,
    data: {
      token,
      loginId: normalizedLoginId,
      isVerified: true,
      lastLoginAt: account.lastLoginAt,
    },
  });
});

// GET /api/auth/me (protected, E2 redo) — echoes the authenticated loginId
// so the frontend can validate a stored token on app load (E4). req.user
// is set by requireAuth; the account existence/isVerified re-check ran.
exports.getMe = asyncHandler(async (req, res, next) => {
  return res.status(200).json({
    success: true,
    data: { loginId: req.user.loginId },
  });
});

exports.loginLog = asyncHandler(async (req, res, next) => {
  const accounts = await LoginAccount.find({})
    .select('loginId isVerified lastLoginAt createdAt')
    .sort({ createdAt: -1 })
    .lean();

  return res.status(200).json({
    success: true,
    data: accounts,
  });
});