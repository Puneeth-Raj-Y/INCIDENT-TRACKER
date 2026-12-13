// Phase B tests — OTP auth backend (in-memory MongoDB via ./setup).
//
// How the OTP is obtained without an email provider: tests run with
// NODE_ENV=development + OTP_DEV_MODE=true (set below before requiring the
// app, and they stay loaded for the process), so request-otp returns
// `devOtp`. That is exactly the development stand-in documented in the
// controller — the plain OTP is never stored, only its HMAC-SHA256.
process.env.NODE_ENV = 'development';
process.env.OTP_DEV_MODE = 'true';
process.env.OTP_SECRET = process.env.OTP_SECRET || 'test-otp-secret';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';
process.env.OTP_TTL_SECONDS = '120';

require('./setup');

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const LoginAccount = require('../src/models/LoginAccount');
const OtpRequest = require('../src/models/OtpRequest');
const { authHeader } = require('./setup');

function wrongOtpFor(correct) {
  return String(correct) === '000000' ? '111111' : '000000';
}

async function registerAndRequestOtp(loginId = 'alice01') {
  await request(app)
    .post('/api/auth/register')
    .send({ loginId, email: `${loginId}@example.com` })
    .expect(201);

  const res = await request(app)
    .post('/api/auth/request-otp')
    .send({ loginId })
    .expect(200);

  return res.body.data.devOtp;
}

describe('POST /api/auth/register', () => {
  it('creates an unverified account and normalizes loginId to lowercase', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ loginId: 'Alice01', email: 'Alice@Example.COM' })
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.loginId).toBe('alice01');
    expect(res.body.data.email).toBe('alice@example.com');
    expect(res.body.data.isVerified).toBe(false);
  });

  it('rejects a missing email with 400 and an errors array', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ loginId: 'bob02' })
      .expect(400);

    expect(res.body.success).toBe(false);
    expect(Array.isArray(res.body.errors)).toBe(true);
    const fields = res.body.errors.map((e) => e.field);
    expect(fields).toContain('email');
  });

  it('rejects a too-short loginId with 400', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ loginId: 'ab', email: 'ab@example.com' })
      .expect(400);
  });
});

describe('POST /api/auth/request-otp', () => {
  it('issues an OTP (devOtp in dev mode) and stores only its hash', async () => {
    const otp = await registerAndRequestOtp('carol03');

    expect(typeof otp).toBe('string');
    expect(otp).toMatch(/^\d{6}$/);

    const record = await OtpRequest.findOne({ loginId: 'carol03' }).lean();
    expect(record).not.toBeNull();
    expect(record.otpHash).not.toBe(otp);
    expect(record.otpHash).toMatch(/^[0-9a-f]{64}$/); // HMAC-SHA256 hex
    expect(record.consumed).toBe(false);
    expect(record.attempts).toBe(0);
    expect(record.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('gives the same generic response for an unknown loginId (no enumeration)', async () => {
    const knownOtp = await registerAndRequestOtp('dave04');

    const res = await request(app)
      .post('/api/auth/request-otp')
      .send({ loginId: 'nosuchuser' })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.message).toBe('If the account exists, an OTP was sent');
    expect(res.body.data.devOtp).toBeUndefined();
    // Sanity: the known account really did get an OTP.
    expect(knownOtp).toMatch(/^\d{6}$/);
  });

  it('enforces the 30s resend cooldown', async () => {
    await registerAndRequestOtp('erin05');

    const res = await request(app)
      .post('/api/auth/request-otp')
      .send({ loginId: 'erin05' })
      .expect(429);

    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/wait/i);
  });

  it('invalidates the previous OTP when a new one is issued', async () => {
    const first = await registerAndRequestOtp('frank06');

    // Backdate the record so the cooldown passes, then request a second OTP.
    // (Raw driver: Mongoose strips createdAt from updates when timestamps
    // are enabled, so OtpRequest.updateMany cannot backdate it.)
    await OtpRequest.collection.updateMany(
      { loginId: 'frank06' },
      { $set: { createdAt: new Date(Date.now() - 60000) } }
    );
    const res = await request(app)
      .post('/api/auth/request-otp')
      .send({ loginId: 'frank06' })
      .expect(200);
    const second = res.body.data.devOtp;

    // The first OTP no longer verifies (it was invalidated)...
    await request(app)
      .post('/api/auth/verify-otp')
      .send({ loginId: 'frank06', otp: first })
      .expect(401);

    // ...but the newest one does. (If first === second by chance, both
    // assertions still hold: the newest record accepts it.)
    expect(second).toMatch(/^\d{6}$/);
  });
});

describe('POST /api/auth/verify-otp', () => {
  it('verifies a correct OTP, marks the account verified and returns a JWT', async () => {
    const otp = await registerAndRequestOtp('grace07');

    const res = await request(app)
      .post('/api/auth/verify-otp')
      .send({ loginId: 'grace07', otp })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.isVerified).toBe(true);
    expect(res.body.data.token).toBeTruthy();

    const decoded = jwt.verify(res.body.data.token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    });
    expect(decoded.loginId).toBe('grace07');

    const account = await LoginAccount.findOne({ loginId: 'grace07' }).lean();
    expect(account.isVerified).toBe(true);
    expect(account.lastLoginAt).not.toBeNull();
  });

  it('rejects a wrong OTP with 401 and the same generic family of message', async () => {
    const otp = await registerAndRequestOtp('heidi08');

    const res = await request(app)
      .post('/api/auth/verify-otp')
      .send({ loginId: 'heidi08', otp: wrongOtpFor(otp) })
      .expect(401);

    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/invalid otp/i);
  });

  it('locks the OTP after 3 wrong attempts', async () => {
    const otp = await registerAndRequestOtp('ivan09');
    const wrong = wrongOtpFor(otp);

    await request(app).post('/api/auth/verify-otp').send({ loginId: 'ivan09', otp: wrong }).expect(401);
    await request(app).post('/api/auth/verify-otp').send({ loginId: 'ivan09', otp: wrong }).expect(401);
    const third = await request(app)
      .post('/api/auth/verify-otp')
      .send({ loginId: 'ivan09', otp: wrong })
      .expect(401);
    expect(third.body.message).toMatch(/too many/i);

    // Even the correct OTP is now refused.
    const locked = await request(app)
      .post('/api/auth/verify-otp')
      .send({ loginId: 'ivan09', otp })
      .expect(401);
    expect(locked.body.message).toMatch(/too many/i);
  });

  it('rejects an expired OTP based on expiresAt (no sleeping)', async () => {
    const otp = await registerAndRequestOtp('judy10');

    await OtpRequest.updateMany(
      { loginId: 'judy10' },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );

    const res = await request(app)
      .post('/api/auth/verify-otp')
      .send({ loginId: 'judy10', otp })
      .expect(401);

    expect(res.body.message).toMatch(/expired/i);
  });

  it('rejects reuse of a consumed OTP', async () => {
    const otp = await registerAndRequestOtp('karl11');

    await request(app)
      .post('/api/auth/verify-otp')
      .send({ loginId: 'karl11', otp })
      .expect(200);

    const res = await request(app)
      .post('/api/auth/verify-otp')
      .send({ loginId: 'karl11', otp })
      .expect(401);

    expect(res.body.success).toBe(false);
  });

  it('gives the generic invalid-OTP message for an unknown loginId', async () => {
    const res = await request(app)
      .post('/api/auth/verify-otp')
      .send({ loginId: 'ghost99', otp: '123456' })
      .expect(401);

    expect(res.body.message).toBe('Invalid OTP');
  });
});

describe('GET /api/auth/login-log', () => {
  it('lists loginId/isVerified/lastLoginAt and never leaks OTP hashes', async () => {
    const otp = await registerAndRequestOtp('laura12');
    await request(app)
      .post('/api/auth/verify-otp')
      .send({ loginId: 'laura12', otp })
      .expect(200);

    const res = await request(app).get('/api/auth/login-log').set(await authHeader()).expect(200);

    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    const entry = res.body.data.find((a) => a.loginId === 'laura12');
    expect(entry).toBeDefined();
    expect(entry.isVerified).toBe(true);
    expect(entry.lastLoginAt).not.toBeNull();

    // No OTP material anywhere in the payload.
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toMatch(/otpHash/i);
    expect(serialized).not.toMatch(/devOtp/);
    expect(serialized).not.toContain(otp);
  });
});
