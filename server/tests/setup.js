// Shared test harness for the backend suites.
//
// HOW TO USE (in each test file, before requiring the app):
//   require('./setup');            // registers hooks + helpers
//   const request = require('supertest');
//   const app = require('../src/app');
//
// The in-memory MongoDB is started here — never via MONGO_URI — so the
// suite can never touch the Atlas database configured in server/.env.
// Each test file gets its own database instance; beforeEach clears the
// Incident collection so tests are isolated from one another.

// Pin a test JWT secret when the environment hasn't provided one, so the
// token helper (signer) and requireAuth (verifier) can never disagree on a
// fallback. Suites that set JWT_SECRET themselves (auth/authz) take
// precedence via the || guard. This file is required before the app in
// every suite, so the pin lands first.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';

const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Incident = require('../src/models/Incident');
const LoginAccount = require('../src/models/LoginAccount');
const OtpRequest = require('../src/models/OtpRequest');

let mongoServer;

// First run downloads a mongod binary (can be slow) — allow generous time.
jest.setTimeout(60000);

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
});

afterEach(async () => {
  await Incident.deleteMany({});
  await LoginAccount.deleteMany({});
  await OtpRequest.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

/**
 * Helper: create one incident through the model with sensible defaults.
 * Pass overrides for the fields a test cares about.
 */
async function createIncident(overrides = {}) {
  const base = {
    title: 'Test incident title',
    service: 'test-service',
    severity: 'P2',
    ...overrides,
  };
  return Incident.create(base);
}

/**
 * E3 helper: a signed JWT for a verified test account.
 *
 * Protected routes (incidents/stats/login-log) require a Bearer token whose
 * account exists and isVerified (requireAuth re-checks per request). Since
 * afterEach wipes LoginAccount, the account+token are created lazily on
 * first use within a test and cached until the wipe; the cache is keyed to
 * the test's account so a stale token is never reused across tests.
 * loginId/email are unique per call (counter + random suffix) so suites
 * running in parallel workers can't collide.
 */
let authCounter = 0;
let cachedAuth = null; // { token, loginId }

async function getAuthToken() {
  if (cachedAuth) {
    const exists = await LoginAccount.exists({ loginId: cachedAuth.loginId });
    if (exists) return cachedAuth.token;
    cachedAuth = null;
  }
  authCounter += 1;
  const suffix = `${authCounter}${Math.floor(Math.random() * 1e6).toString().padStart(6, '0')}`;
  const loginId = `testuser${suffix}`;
  await LoginAccount.create({
    loginId,
    email: `testuser${suffix}@example.com`,
    isVerified: true,
    lastLoginAt: new Date(),
  });
  const secret = process.env.JWT_SECRET || 'test-jwt-secret';
  const token = jwt.sign({ loginId }, secret, { expiresIn: '1h' });
  cachedAuth = { token, loginId };
  return token;
}

/** Supertest helper: `.set(await authHeader())` on protected requests. */
async function authHeader() {
  return { Authorization: `Bearer ${await getAuthToken()}` };
}

module.exports = { createIncident, getAuthToken, authHeader };
