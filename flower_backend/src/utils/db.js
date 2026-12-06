// src/utils/db.js
const mongoose = require('mongoose');
const dns = require('dns');

/**
 * `mongodb+srv://` needs an SRV lookup, which some local resolvers (office
 * Wi-Fi, VPNs) fail. `DNS_SERVERS=8.8.8.8,8.8.4.4` points Node's resolver at
 * public DNS for that case. Opt-in only.
 */
if (process.env.DNS_SERVERS) {
  dns.setServers(process.env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean));
}

let connecting = null;

/**
 * One connection per worker, reused across invocations. A concurrent first
 * request waits on the same promise rather than opening a second pool.
 */
const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (connecting) return connecting;

  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI is not configured');

  const isCosmos = /cosmos\.azure\.com/i.test(uri);

  connecting = mongoose
    .connect(uri, {
      dbName: process.env.DATABASE_NAME || 'flowerapp',
      serverSelectionTimeoutMS: 30000,
      socketTimeoutMS: 30000,
      // Cosmos DB for MongoDB rejects retryable writes.
      ...(isCosmos ? { retryWrites: false, maxIdleTimeMS: 120000 } : {})
    })
    .then((conn) => conn.connection)
    .finally(() => {
      connecting = null;
    });

  return connecting;
};

module.exports = connectDB;
