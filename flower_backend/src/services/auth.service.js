const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { httpError } = require('../utils/http');
const { signAccessToken, signRefreshToken } = require('../middleware/auth');

/**
 * Sign-in and the signed-in account. Accounts are created with
 * `npm run create:admin`; there is no public sign-up. A forgotten password is
 * reset by running the same script again with the same email.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MOBILE = /^(?:\+?91[-\s]?)?[6-9]\d{9}$/;

const normEmail = (email) => String(email || '').trim().toLowerCase();
const normPhone = (phone) => String(phone || '').replace(/[\s-]/g, '');

function assertPassword(password) {
  if (!password || String(password).length < 8) throw httpError(400, 'Use at least 8 characters for the password');
  if (!/[0-9]/.test(password)) throw httpError(400, 'Include at least one number in the password');
}

function publicUser(user) {
  return { _id: user._id, name: user.name, email: user.email, mobile: user.mobile, role: user.role };
}

function session(user) {
  return { accessToken: signAccessToken(user), refreshToken: signRefreshToken(user), user: publicUser(user) };
}

/* ------------------------------------------------------------------ sign-in */

async function login({ email, password }) {
  const user = await User.findOne({ email: normEmail(email) });
  const ok = user && (await bcrypt.compare(String(password || ''), user.passwordHash));
  if (!ok) throw httpError(401, 'Incorrect email or password');
  if (!user.isActive) throw httpError(403, 'This account has been deactivated.');
  return session(user);
}

async function refresh({ refreshToken }) {
  let decoded;
  try {
    decoded = jwt.verify(String(refreshToken || ''), process.env.JWT_REFRESH_SECRET);
  } catch {
    throw httpError(401, 'Session expired. Please sign in again.');
  }
  const user = await User.findById(decoded.userId);
  if (!user || !user.isActive) throw httpError(401, 'Session expired. Please sign in again.');
  return { accessToken: signAccessToken(user), user: publicUser(user) };
}

/* ---------------------------------------------------------------- account */

async function changePassword(user, { currentPassword, newPassword }) {
  if (!(await bcrypt.compare(String(currentPassword || ''), user.passwordHash))) {
    throw httpError(400, 'Current password is not right');
  }
  assertPassword(newPassword);
  user.passwordHash = await bcrypt.hash(String(newPassword), 10);
  await user.save();
  return { message: 'Password changed' };
}

async function updateProfile(user, { name, mobile }) {
  const name_ = String(name || '').trim();
  const mobile_ = normPhone(mobile);
  if (!name_) throw httpError(400, 'Name is required');
  if (!MOBILE.test(mobile_)) throw httpError(400, 'Enter a valid 10-digit mobile number');
  Object.assign(user, { name: name_, mobile: mobile_ });
  await user.save();
  return publicUser(user);
}

module.exports = {
  login,
  refresh,
  changePassword,
  updateProfile,
  publicUser,
  normPhone,
  MOBILE,
  EMAIL
};
