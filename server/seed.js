/**
 * Seed script for Phase 4 verification.
 * Creates 4 deterministic incidents so GET /api/stats has hand-computable results:
 *   - A: open,        created T0
 *   - B: investigating, created T0+1h
 *   - C: resolved,    created T0+2h, resolvedAt = createdAt + 45 min  (duration 45 min)
 *   - D: resolved,    created T0+3h, resolvedAt = createdAt + 30 min  (duration 30 min)
 * Expected /api/stats:
 *   byStatus: { open: 1, investigating: 1, resolved: 2 }
 *   bySeverity: { P1: 2, P2: 2, P3: 0, P4: 0 }
 *   avgTimeToResolveMinutes: 37.5
 *
 * Usage: cd server && node seed.js   (requires MONGO_URI in .env)
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Incident = require('./src/models/Incident');

async function seed() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error('Missing MONGO_URI environment variable.');
    process.exit(1);
  }
  try {
    await mongoose.connect(uri);
    await Incident.deleteMany({});

    const base = new Date('2024-01-01T00:00:00Z');
    const hour = 60 * 60 * 1000;
    const minute = 60 * 1000;

    await Incident.create([
      {
        title: 'Seed: checkout latency',
        service: 'payments-api',
        severity: 'P1',
        status: 'open',
        description: 'P1 open incident',
        createdAt: new Date(base.getTime()),
      },
      {
        title: 'Seed: auth latency',
        service: 'auth-service',
        severity: 'P2',
        status: 'investigating',
        description: 'P2 investigating incident',
        createdAt: new Date(base.getTime() + hour),
      },
      {
        title: 'Seed: db timeouts',
        service: 'db-primary',
        severity: 'P1',
        status: 'resolved',
        description: 'Resolved after 45 minutes',
        resolutionNote: 'Fix applied',
        createdAt: new Date(base.getTime() + 2 * hour),
        resolvedAt: new Date(base.getTime() + 2 * hour + 45 * minute),
      },
      {
        title: 'Seed: api errors',
        service: 'api-gateway',
        severity: 'P2',
        status: 'resolved',
        description: 'Resolved after 30 minutes',
        resolutionNote: 'Fixed',
        createdAt: new Date(base.getTime() + 3 * hour),
        resolvedAt: new Date(base.getTime() + 3 * hour + 30 * minute),
      },
    ]);

    console.log('Seed data inserted (4 incidents).');
    await mongoose.disconnect();
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exit(1);
  }
}

seed();
