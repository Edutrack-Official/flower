/**
 * FlowerApp server: the API at /api and, when it has been built, the web app
 * at every other path. One process, one URL — which is what a single Render
 * web service runs.
 */
const fs = require('fs');
const path = require('path');

// Local runs read .env; on Render the variables come from the dashboard.
// Never under test: .env holds the real database and mail key.
const envFile = path.join(__dirname, '.env');
if (process.env.NODE_ENV !== 'test' && fs.existsSync(envFile)) process.loadEnvFile(envFile);

const express = require('express');
const { router } = require('./src/utils/http');

for (const f of fs.readdirSync(path.join(__dirname, 'src/routes')).filter((n) => n.endsWith('.js')).sort()) {
  require(path.join(__dirname, 'src/routes', f));
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  /**
   * CORS only matters when the web app is served from somewhere else — in
   * development, Vite on :5195. In production the app and API share an origin
   * and this does nothing. CORS_ORIGIN is a comma-separated allow-list.
   */
  const allowed = (process.env.CORS_ORIGIN || 'http://localhost:5195').split(',').map((s) => s.trim());
  app.use((req, res, next) => {
    const origin = req.get('origin');
    if (origin && allowed.includes(origin)) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use(express.json({ limit: '200kb' }));
  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api', router);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // Malformed JSON bodies.
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body is not valid JSON' });
    next(err);
  });

  const web = path.join(__dirname, '..', 'flower_web', 'dist');
  if (fs.existsSync(web)) {
    // Hashed assets can be cached for good; index.html must not be, or a
    // deploy is invisible until the browser's cache expires.
    app.use(express.static(web, { index: false, maxAge: '1y', immutable: true }));
    app.get('*', (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(web, 'index.html')));
  }

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 7095;
  createApp().listen(port, () => console.log(`BPPS Flower App listening on http://localhost:${port}`));
}

module.exports = { createApp };
