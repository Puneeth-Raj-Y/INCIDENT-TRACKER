const jwt = require('jsonwebtoken');
const LoginAccount = require('../models/LoginAccount');
const AppError = require('../utils/AppError');

/**
 * requireAuth — Bearer-token guard.
 *
 * Phase B: this middleware EXISTS but is intentionally NOT applied to any
 * route yet, so existing incident API behaviour and tests stay unchanged.
 * Phase E will mount it at router level on the incident/stats routers.
 *
 * Rules (hardened in Phase E1 terms, implemented here):
 *   - Token read ONLY from `Authorization: Bearer <token>`.
 *   - Verified with jwt.verify + explicit algorithms: ['HS256'] — the
 *     header's alg is never trusted.
 *   - No token            -> 401 "Authentication required"
 *   - Anything else wrong -> 401 "Invalid or expired token" (no reason leaked:
 *                            malformed, tampered, expired, wrong secret all
 *                            look identical to the caller)
 *   - On success the LoginAccount is re-checked (exists + isVerified), so a
 *     deleted/unverified account's token stops working immediately.
 *   - Sets req.user = { loginId }.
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