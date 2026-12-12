const mongoose = require('mongoose');

// Map Mongoose connection readyState to a readable label
const DB_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

function dbStateLabel(readyState) {
  return DB_STATES[readyState] || 'unknown';
}

// GET /api/health — reports server status plus DB connection state.
// 200 with db "connected", or 503 (Service Unavailable) when the DB is down.
async function getHealth(req, res) {
  const readyState = mongoose.connection.readyState;
  const dbState = dbStateLabel(readyState);
  const uptimeSeconds = Math.floor(process.uptime());

  if (readyState === 1) {
    return res.status(200).json({
      success: true,
      data: { status: 'ok', db: 'connected', uptime: uptimeSeconds },
    });
  }

  return res.status(503).json({
    success: false,
    message: 'Database unavailable',
    data: { status: 'degraded', db: dbState },
  });
}

module.exports = { getHealth };
