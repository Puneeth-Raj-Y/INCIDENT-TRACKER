const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const healthRouter = require('./routes/health.routes');
const incidentRouter = require('./routes/incident.routes');
const statsRouter = require('./routes/stats.routes');
const authRouter = require('./routes/auth.routes');
const notFoundHandler = require('./middleware/notFoundHandler');
const errorHandler = require('./middleware/errorHandler');

const app = express();

// E5: security headers first (X-Content-Type-Options, frame, referrer
// policy, etc.). Trade-off: helmet's defaults assume an HTML/content API;
// for this JSON API they are harmless and purely additive.
app.use(helmet());

// E5: cap request bodies at 10kb. Every legitimate payload here is a few
// hundred bytes (incident fields, OTP codes). Trade-off: a future feature
// needing larger uploads must raise this deliberately — accidental huge
// bodies (memory pressure, slow-loris style abuse) are rejected by the
// body parser before any route code runs.
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// E5: CORS pinned to CLIENT_URL with NO wildcard fallback (fails closed).
// Trade-off: if CLIENT_URL is unset/misconfigured, browser calls from
// other origins are blocked (the API stays reachable same-origin and via
// non-browser clients). Local dev already sets CLIENT_URL=http://localhost:5173
// in server/.env (see .env.example) — the previous '*' fallback silently
// allowed any origin whenever the variable was forgotten.
app.use(
  cors({
    origin: process.env.CLIENT_URL || false,
  })
);

// E5: rate limiting. Strict on the two OTP endpoints (credential guessing
// is the threat: the per-OTP 3-attempt cap limits one code, this limits
// how many codes an IP can request/try at all); looser on the rest of the
// API. Both are SKIPPED under Jest — the suites legitimately fire dozens
// of OTP requests and would flake (observed live: 8 × 429 in auth.test.js
// when the bypass keyed only on NODE_ENV, which those suites flip to
// 'development' to enable devOtp). JEST_WORKER_ID is set by Jest in every
// worker and never present in a real deployment, and it is evaluated per
// request so suite env-flipping can't defeat it. The honest cost: limiter
// behaviour isn't exercised by the suite (verified manually instead).
// Behind a proxy, `trust proxy` must be configured for the IP keying to
// see real client IPs — not set here (direct deployment assumed).
const skipInTest = () =>
  process.env.JEST_WORKER_ID !== undefined || process.env.NODE_ENV === 'test';

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});

// Health route — spec lists GET /health under base /api; mounted here too
// so both /health and /api/health report DB status.
app.use('/health', healthRouter);
app.use('/api/health', healthRouter);

// Incidents API — protected at router level inside incident.routes.js (E2)
app.use('/api/incidents', apiLimiter, incidentRouter);

// Stats API (single aggregation endpoint) — protected in stats.routes.js (E2)
app.use('/api/stats', apiLimiter, statsRouter);

// Auth API (OTP login): the two OTP endpoints get the strict limiter;
// register/login-log/me ride the looser one. requireAuth is applied
// per-route inside auth.routes.js (E2).
app.use('/api/auth/request-otp', otpLimiter);
app.use('/api/auth/verify-otp', otpLimiter);
app.use('/api/auth', apiLimiter, authRouter);

// 404 handler for unknown routes (must be after all routes)
app.use(notFoundHandler);

// Central error middleware (must be last)
app.use(errorHandler);

module.exports = app;
