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
 *
 * Connects through the shared config/db.js (see below) rather than calling
 * mongoose.connect() directly, so the dns.setServers(...) workaround in db.js
 * is applied here too.
 */
require('dotenv').config();

// Connect through the shared config/db.js instead of mongoose.connect()
// directly. db.js applies the dns.setServers(['8.8.8.8', '1.1.1.1'])
// workaround before the driver resolves mongodb+srv:// SRV records; this
// script previously connected on its own, so the workaround never ran here
// and SRV lookups failed with querySrv ECONNREFUSED even though
// `npm run dev` (which loads db.js via server.js) connected fine.
const mongoose = require('mongoose');
const connectDB = require('./src/config/db');
const Incident = require('./src/models/Incident');

async function seed() {
  try {
    // connectDB() fails fast (clear message + exit 1) if MONGO_URI is missing
    // or the connection cannot be established, so seed.js needs no duplicate
    // connection handling of its own.
    await connectDB();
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
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exit(1);
  }
}

seed();
