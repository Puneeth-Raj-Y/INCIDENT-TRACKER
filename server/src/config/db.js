// Windows workaround: Node's resolver was picking up an unreachable DNS server,
// so SRV lookups for mongodb+srv:// failed with querySrv ECONNREFUSED
// even though nslookup worked. Force known public resolvers.
const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
const mongoose = require('mongoose');

/**
 * Connect to MongoDB using MONGO_URI from env.
 * Fail fast with a clear message if MONGO_URI is missing or connection fails.
 */
async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error('Missing MONGO_URI environment variable. Set it in .env (see .env.example).');
    process.exit(1);
  }
  try {
    await mongoose.connect(uri);
    console.log('MongoDB connected');
  } catch (err) {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  }
}

module.exports = connectDB;
