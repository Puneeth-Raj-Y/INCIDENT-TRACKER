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

const mongoose = require('mongoose');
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

module.exports = { createIncident };
