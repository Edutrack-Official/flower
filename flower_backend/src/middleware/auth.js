const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { httpError } = require('../utils/http');

const ACCESS_TTL = '12h';
const REFRESH_TTL = '30d';

const signAccessToken = (user) =>
  jwt.sign({ userId: String(user._id), role: user.role }, process.env.JWT_SECRET, { expiresIn: ACCESS_TTL });

const signRefreshToken = (user) =>
  jwt.sign({ userId: String(user._id) }, process.env.JWT_REFRESH_SECRET, { expiresIn: REFRESH_TTL });

/**
 * Resolve the bearer token to a live account.
 *
 * The account is re-read on every request, so a deactivated account is shut
 * out at once rather than when its token happens to expire.
 */
async function authenticate(request) {
  const header = request.get('authorization') || '';
  if (!header.startsWith('Bearer ')) throw httpError(401, 'Please sign in');

  let decoded;
  try {
    decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
  } catch {
    throw httpError(401, 'Session expired. Please sign in again.');
  }

  const user = await User.findById(decoded.userId);
  if (!user || !user.isActive) throw httpError(401, 'This account is not active');
  return user;
}

/** Everyone who can sign in runs the business; there is no customer login. */
const requireAdmin = async (request) => {
  const user = await authenticate(request);
  if (user.role !== 'admin') throw httpError(403, 'Admins only');
  return user;
};

module.exports = { signAccessToken, signRefreshToken, authenticate, requireAdmin };
