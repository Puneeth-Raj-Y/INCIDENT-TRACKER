// Phase E3 — Authorization enforcement (requireAuth) tests.
//
// Protected routes must reject: no token, garbage token, wrong-secret
// token, expired token, and a valid token whose account was deleted —
// all with the uniform non-leaky 401s. Public routes must keep working
// tokenless. GET /api/auth/me returns the caller's loginId.
//
// This file intentionally sets the same dev-auth env as auth.test.js so the
// OTP endpoints behave identically regardless of suite order.

process.env.NODE_ENV = 'development';
process.env.OTP_DEV_MODE = 'true';
process.env.OTP_SECRET = process.env.OTP_SECRET || 'test-otp-secret';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';
process.env.OTP_TTL_SECONDS = '120';

require('./setup');

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { createIncident, getAuthToken } = require('./setup');
const LoginAccount = require('../src/models/LoginAccount');

const SECRET = process.env.JWT_SECRET;

function signToken(payload, secret, options) {
  return jwt.sign(payload, secret, options);
}

async function makeVerifiedAccount(loginId) {
  return LoginAccount.create({
    loginId,
    email: `${loginId}@example.com`,
    isVerified: true,
    lastLoginAt: new Date(),
  });
}

const PROTECTED_CALLS = [
  ['GET', '/api/incidents'],
  ['POST', '/api/incidents'],
  ['GET', '/api/stats'],
  ['GET', '/api/auth/login-log'],
  ['GET', '/api/auth/me'],
];

describe('E3: protected routes reject missing tokens', () => {
  it.each(PROTECTED_CALLS)('%s %s -> 401 Authentication required (no token)', async (method, path) => {
    const res = await request(app)[method.toLowerCase()](path).send({});

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Authentication required');
  });

  it('incident sub-resource routes also require a token', async () => {
    const created = await createIncident({ title: 'Authz probe incident' });

    const checks = [
      request(app).get(`/api/incidents/${created._id}`),
      request(app).patch(`/api/incidents/${created._id}`).send({ title: 'Nope nope nope' }),
      request(app).patch(`/api/incidents/${created._id}/status`).send({ status: 'investigating' }),
      request(app).post(`/api/incidents/${created._id}/updates`).send({ message: 'hi there team' }),
      request(app).delete(`/api/incidents/${created._id}`),
    ];

    for (const pending of checks) {
      const res = await pending;
      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Authentication required');
    }
  });
});

describe('E3: protected routes reject bad tokens (uniform Invalid or expired token)', () => {
  const BAD_TOKENS = [
    ['garbage string', () => 'not-a-jwt-at-all'],
    ['wrong-secret token', () => signToken({ loginId: 'whoever01' }, 'a-totally-different-secret', { expiresIn: '1h' })],
    ['expired token', () => signToken({ loginId: 'whoever01' }, SECRET, { expiresIn: '-1s' })],
  ];

  it.each(BAD_TOKENS)('%s -> 401 on GET /api/incidents', async (_label, makeToken) => {
    const res = await request(app)
      .get('/api/incidents')
      .set('Authorization', `Bearer ${makeToken()}`);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Invalid or expired token');
  });

  it('expired token -> 401 on GET /api/stats', async () => {
    const token = signToken({ loginId: 'whoever01' }, SECRET, { expiresIn: '-1s' });
    const res = await request(app).get('/api/stats').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid or expired token');
  });

  it('malformed Authorization header (no Bearer prefix) -> 401 Authentication required', async () => {
    const token = await getAuthToken();
    const res = await request(app).get('/api/incidents').set('Authorization', token);

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Authentication required');
  });
});

describe('E3: deleted account kills its token', () => {
  it('valid token + deleted LoginAccount -> 401 Invalid or expired token', async () => {
    const account = await makeVerifiedAccount('goner01');
    const token = signToken({ loginId: account.loginId }, SECRET, { expiresIn: '1h' });

    // Sanity: works while the account exists.
    const ok = await request(app)
      .get('/api/incidents')
      .set('Authorization', `Bearer ${token}`);
    expect(ok.status).toBe(200);

    await LoginAccount.deleteOne({ loginId: 'goner01' });

    const res = await request(app)
      .get('/api/incidents')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid or expired token');
  });

  it('valid token + unverified account -> 401 Invalid or expired token', async () => {
    await LoginAccount.create({
      loginId: 'pending01',
      email: 'pending01@example.com',
      isVerified: false,
    });
    const token = signToken({ loginId: 'pending01' }, SECRET, { expiresIn: '1h' });

    const res = await request(app).get('/api/stats').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid or expired token');
  });
});

describe('E3: public routes still work without a token', () => {
  it('GET /api/health -> 200 tokenless', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  it('POST /api/auth/register -> 201 tokenless', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ loginId: 'public01', email: 'public01@example.com' });

    expect(res.status).toBe(201);
    expect(res.body.data.loginId).toBe('public01');
  });

  it('POST /api/auth/request-otp -> 200 tokenless (devOtp in dev mode)', async () => {
    const res = await request(app)
      .post('/api/auth/request-otp')
      .send({ loginId: 'public01' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('POST /api/auth/verify-otp with a bad OTP -> 401 Invalid OTP (not "Authentication required")', async () => {
    const res = await request(app)
      .post('/api/auth/verify-otp')
      .send({ loginId: 'public01', otp: '000000' });

    expect(res.status).toBe(401);
    // The auth endpoint itself answered — the guard did not blanket-reject.
    expect(res.body.message).toMatch(/invalid otp/i);
  });
});

describe('E3: GET /api/auth/me', () => {
  it('returns { loginId } with a valid token', async () => {
    const account = await makeVerifiedAccount('meprobe01');
    const token = signToken({ loginId: account.loginId }, SECRET, { expiresIn: '1h' });

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({ loginId: 'meprobe01' });
  });

  it('without a token -> 401 Authentication required', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Authentication required');
  });
});
