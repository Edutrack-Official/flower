/**
 * Test harness: a throwaway MongoDB, the real Express app on a random port,
 * and a `call` that hits a route by its name over HTTP — so the tests cover
 * routing, body parsing and auth exactly as production runs them.
 */
const path = require('path');
const ROOT = path.join(__dirname, '..');

// Set first: it stops server.js loading .env (the real database and mail key).
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh';
process.env.OTP_DEV_ECHO = 'true';
delete process.env.BREVO_API_KEY;

let passes = 0;
let failures = 0;
const check = (label, ok, detail) => {
  if (ok) {
    passes++;
    console.log(`PASS  ${label}`);
  } else {
    failures++;
    console.log(`FAIL  ${label}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`);
  }
};

let mongo;
let server;
let base;
let registry;

async function call(name, { token, body, query = {}, params = {}, method } = {}) {
  const r = registry[name];
  if (!r) throw new Error(`No route named ${name}`);
  const verb = method || (r.methods.length === 1 ? r.methods[0] : body === undefined ? 'GET' : 'POST');
  const url = new URL(`${base}/api/${r.path.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(params[k]))}`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method: verb,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: verb === 'GET' ? undefined : JSON.stringify(body || {})
  });
  return { status: res.status, body: await res.json() };
}

async function start() {
  const { MongoMemoryServer } = require(path.join(ROOT, 'node_modules/mongodb-memory-server'));
  mongo = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongo.getUri();
  process.env.DATABASE_NAME = 'flowerapp_test';
  const { createApp } = require(path.join(ROOT, 'server.js'));
  registry = require(path.join(ROOT, 'src/utils/http')).registry;
  await new Promise((resolve) => {
    server = createApp().listen(0, () => {
      base = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
  await require(path.join(ROOT, 'src/utils/db'))();
}

async function stop() {
  server.close();
  await require('mongoose').disconnect();
  if (mongo) await mongo.stop();
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
}

module.exports = { call, check, start, stop, ROOT };
