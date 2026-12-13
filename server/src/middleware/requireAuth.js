const jwt = require('jsonwebtoken');
const LoginAccount = require('../models/LoginAccount');
const AppError = require('../utils/AppError');

/**
 * requireAuth — Bearer-token guard (Phase E1 contract, verified by tests).
 *
 * Mounted at ROUTER level (router.use(requireAuth)) on the incident and
 * stats routers, and on GET /api/auth/me + GET /api/auth/login-log, so no
 * future route can be accidentally left public. Public by design:
 * GET /api/health and POST /api/auth/{register,request-otp,verify-otp}.
 *
 * Rules:
 *   - Token read ONLY from `Authorization: Bearer <token>` (never cookies,
 *     query strings, or bodies).
 *   - Verified with jwt.verify + explicit algorithms: ['HS256'] — the
 *     token header's alg is never trusted (algorithm-confusion safe).
 *   - No token            -> 401 "Authentication required"
 *   - Anything else wrong -> 401 "Invalid or expired token" (no reason leaked:
 *                            malformed, tampered, expired, wrong secret,
 *                            deleted/unverified account — all identical).
 *   - On success the LoginAccount is re-checked (exists + isVerified), so a
 *     deleted/unverified account's token stops working immediately, long
 *     before its 1h JWT expiry.
 *   - Sets req.user = { loginId }.
 *
 * All failures go through next(AppError) into the central error handler,
 * which renders the standard { success: false, message } envelope. Every
 * JWT failure is caught HERE and mapped to the generic 401, so the error
 * handler needs no JsonWebTokenError/TokenExpiredError branches.
 */
async function requireAuth(req, res, next) {
  const header = req.headers && req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    return next(new AppError('Authentication required', 401));
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return next(new AppError('Authentication required', 401));
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET || 'dev-jwt-secret', {
      algorithms: ['HS256'],
    });
  } catch (err) {
    return next(new AppError('Invalid or expired token', 401));
  }

  try {
    const account = await LoginAccount.findOne({ loginId: decoded.loginId }).lean();
    if (!account || !account.isVerified) {
      return next(new AppError('Invalid or expired token', 401));
    }
  } catch (err) {
    return next(new AppError('Invalid or expired token', 401));
  }

  req.user = { loginId: decoded.loginId };
  return next();
}

module.exports = requireAuth;