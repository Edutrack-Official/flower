const express = require('express');
const connectDB = require('./db');

/**
 * Every route goes through `route()`: connect, authenticate, run, and turn
 * whatever was thrown into a status and `{ error }` the web app can show.
 *
 * Routes register on one Express router mounted at `/api` by server.js. The
 * route table is also kept by name in `registry`, so the tests can call a
 * route by the same name the code uses.
 */

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    if (details) this.details = details;
  }
}

const httpError = (status, message, details) => new HttpError(status, message, details);

function toResponse(err) {
  if (err && err.name === 'ValidationError') {
    const first = Object.values(err.errors || {})[0];
    return { status: 400, body: { error: (first && first.message) || 'Invalid data' } };
  }
  if (err && err.name === 'CastError') {
    return { status: 400, body: { error: 'Invalid id' } };
  }
  if (err && err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0];
    const message = field === 'email' ? 'An account with this email already exists.' : 'This record already exists.';
    return { status: 409, body: { error: message } };
  }
  const status = (err && err.status) || 500;
  if (status >= 500) console.error(err);
  return {
    status,
    body: {
      error: status >= 500 ? 'Something went wrong. Please try again.' : err.message,
      ...(err && err.details ? { details: err.details } : {})
    }
  };
}

const router = express.Router();
const registry = {};

/**
 * @param name     unique route name (used by the tests)
 * @param methods  e.g. ['POST']
 * @param path     route under /api, with `{id}` placeholders
 * @param guard    optional `(req) => Promise<user>` from middleware/auth
 * @param fn       `({ body, params, query, user, request }) => json`
 */
function route(name, methods, path, guard, fn) {
  if (registry[name]) throw new Error(`Duplicate route name ${name}`);
  registry[name] = { methods, path };
  const expressPath = `/${path.replace(/\{(\w+)\}/g, ':$1')}`;

  for (const method of methods) {
    router[method.toLowerCase()](expressPath, async (req, res) => {
      try {
        await connectDB();
        const user = guard ? await guard(req) : null;
        const result = await fn({ body: req.body || {}, params: req.params, query: req.query, user, request: req });
        res.status(200).json(result === undefined ? { ok: true } : result);
      } catch (err) {
        const { status, body } = toResponse(err);
        res.status(status).json(body);
      }
    });
  }
}

module.exports = { route, router, registry, httpError, HttpError };
