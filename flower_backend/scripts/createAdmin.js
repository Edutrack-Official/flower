/**
 * Create (or reset) an admin account.
 *
 *   npm run create:admin -- "Owner Name" owner@example.com 9876543210 "password123"
 *
 * Reads MONGO_URI / DATABASE_NAME from .env, so it talks to the same database
 * the local server does. On Render, run it from the service Shell.
 */
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const connectDB = require('../src/utils/db');
const { User } = require('../src/models');

(async () => {
  const [name, email, mobile, password] = process.argv.slice(2);
  if (!name || !email || !mobile || !password) {
    console.error('Usage: npm run create:admin -- "Name" email mobile password');
    process.exit(1);
  }
  if (password.length < 8 || !/[0-9]/.test(password)) {
    console.error('Use at least 8 characters, including a number, for the password');
    process.exit(1);
  }

  await connectDB();
  const passwordHash = await bcrypt.hash(password, 10);
  const address = email.trim().toLowerCase();
  const user = await User.findOneAndUpdate(
    { email: address },
    { $set: { name, mobile, passwordHash, role: 'admin', isActive: true } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  console.log(`Admin ready: ${user.email}`);
  await require('mongoose').disconnect();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
