// Phase 5 — GET /api/stats ($facet aggregation) against known data.
// Mirrors server/seed.js: two resolved incidents lasting 45 and 30 minutes
// -> average 37.5 minutes. Also covers the zero-resolved case -> null.

require('./setup');
const request = require('supertest');
const app = require('../src/app');
const Incident = require('../src/models/Incident');
const { authHeader } = require('./setup');

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

async function seedStatsData() {
  const base = new Date('2024-01-01T00:00:00Z');
  await Incident.create([
    {
      title: 'Seed: checkout latency',
      service: 'payments-api',
      severity: 'P1',
      status: 'open',
      createdAt: new Date(base.getTime()),
    },
    {
      title: 'Seed: auth latency',
      service: 'auth-service',
      severity: 'P2',
      status: 'investigating',
      createdAt: new Date(base.getTime() + HOUR),
    },
    {
      title: 'Seed: db timeouts',
      service: 'db-primary',
      severity: 'P1',
      status: 'resolved',
      resolutionNote: 'Fix applied',
      createdAt: new Date(base.getTime() + 2 * HOUR),
      resolvedAt: new Date(base.getTime() + 2 * HOUR + 45 * MINUTE),
    },
    {
      title: 'Seed: api errors',
      service: 'api-gateway',
      severity: 'P2',
      status: 'resolved',
      resolutionNote: 'Fixed',
      createdAt: new Date(base.getTime() + 3 * HOUR),
      resolvedAt: new Date(base.getTime() + 3 * HOUR + 30 * MINUTE),
    },
  ]);
}

describe('GET /api/stats with known data', () => {
  beforeEach(seedStatsData);

  it('returns counts by status and severity and the hand-calculable average', async () => {
    const res = await request(app).get('/api/stats').set(await authHeader());

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.byStatus).toEqual({ open: 1, investigating: 1, resolved: 2 });
    expect(res.body.data.bySeverity).toEqual({ P1: 2, P2: 2, P3: 0, P4: 0 });
    // (45 + 30) / 2 = 37.5 minutes
    expect(res.body.data.avgTimeToResolveMinutes).toBe(37.5);
  });
});

describe('GET /api/stats edge cases', () => {
  it('returns avgTimeToResolveMinutes null when nothing is resolved', async () => {
    await Incident.create({
      title: 'Only an open incident here',
      service: 'solo-service',
      severity: 'P3',
      status: 'open',
    });

    const res = await request(app).get('/api/stats').set(await authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.byStatus).toEqual({ open: 1, investigating: 0, resolved: 0 });
    expect(res.body.data.bySeverity).toEqual({ P1: 0, P2: 0, P3: 1, P4: 0 });
    expect(res.body.data.avgTimeToResolveMinutes).toBeNull();
  });

  it('returns zeroed counts and null average on an empty database', async () => {
    const res = await request(app).get('/api/stats').set(await authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.byStatus).toEqual({ open: 0, investigating: 0, resolved: 0 });
    expect(res.body.data.bySeverity).toEqual({ P1: 0, P2: 0, P3: 0, P4: 0 });
    expect(res.body.data.avgTimeToResolveMinutes).toBeNull();
  });
});
