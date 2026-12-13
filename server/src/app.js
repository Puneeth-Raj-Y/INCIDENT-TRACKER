const express = require('express');
const cors = require('cors');
const healthRouter = require('./routes/health.routes');
const incidentRouter = require('./routes/incident.routes');
const statsRouter = require('./routes/stats.routes');
const authRouter = require('./routes/auth.routes');
const notFoundHandler = require('./middleware/notFoundHandler');
const errorHandler = require('./middleware/errorHandler');

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CORS: restrict to CLIENT_URL if set, otherwise allow all (dev convenience)
const corsOptions = {
  origin: process.env.CLIENT_URL || '*',
};
app.use(cors(corsOptions));

// Health route — spec lists GET /health under base /api; mounted here too
// so both /health and /api/health report DB status.
app.use('/health', healthRouter);
app.use('/api/health', healthRouter);

// Incidents API
app.use('/api/incidents', incidentRouter);

// Stats API (single aggregation endpoint)
app.use('/api/stats', statsRouter);

// Auth API (OTP login) — public endpoints; requireAuth exists but is NOT
// applied to incident/stats routes in this phase (Phase E).
app.use('/api/auth', authRouter);

// 404 handler for unknown routes (must be after all routes)
app.use(notFoundHandler);

// Central error middleware (must be last)
app.use(errorHandler);

module.exports = app;
