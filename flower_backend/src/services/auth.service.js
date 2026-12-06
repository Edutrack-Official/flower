const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { httpError } = require('../utils/http');
const { sendCodeEmail, devEcho } = require('../utils/email');
const { signAccessToken, signRefreshToken } = require('../middleware/auth');

/**
 * Sign-in and password reset. Accounts are created with
 * `npm run create:admin`; there is no public sign-up.
 *
 * Reset codes: six digits from a real random source, only a hash stored,
 * emailed, expired after 10 minutes and burnt after 5 wrong tries.
 */

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 30 * 1000;

const generateOtp = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const hashOtp = (otp) => crypto.createHash('sha256').update(String(otp)).digest('hex');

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

/* ----------------------------------------------------------- password reset */

async function forgotPassword({ email }) {
  const email_ = normEmail(email);
  if (!email_) throw httpError(400, 'Email is required');
  const user = await User.findOne({ email: email_ });
  // Only staff have accounts, so saying "not registered" helps more than it leaks.
  if (!user) throw httpError(404, 'No account is registered with that email address.');

  const sentAt = user.passwordReset && user.passwordReset.sentAt;
  if (sentAt && Date.now() - sentAt.getTime() < RESEND_COOLDOWN_MS) {
    throw httpError(429, 'A code was sent a moment ago. Please wait 30 seconds before asking again.');
  }
  const otp = generateOtp();
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        'passwordReset.otpHash': hashOtp(otp),
        'passwordReset.expiresAt': new Date(Date.now() + OTP_TTL_MS),
        'passwordReset.attempts': 0,
        'passwordReset.sentAt': new Date()
      }
    }
  );
  await sendCodeEmail({ toEmail: user.email, name: user.name, otp, minutes: OTP_TTL_MS / 60000, purpose: 'reset' });
  return { message: 'A reset code has been sent to your email.', ...(devEcho() ? { devOtp: otp } : {}) };
}

/** Every failure gives the same message, so a guesser learns nothing. */
async function consumeCode(email, otp, { spend }) {
  const invalid = () => httpError(400, 'That code is not right or has expired.');
  if (!email || !otp) throw invalid();

  const user = await User.findOne({ email: normEmail(email) });
  const slot = user && user.passwordReset;
  if (!slot || !slot.otpHash) throw invalid();

  if (!slot.expiresAt || slot.expiresAt.getTime() < Date.now() || (slot.attempts || 0) >= OTP_MAX_ATTEMPTS) {
    await User.updateOne({ _id: user._id }, { $set: { 'passwordReset.otpHash': null } });
    throw invalid();
  }

  const supplied = hashOtp(String(otp).trim());
  if (!crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(String(slot.otpHash)))) {
    await User.updateOne({ _id: user._id }, { $inc: { 'passwordReset.attempts': 1 } });
    throw invalid();
  }

  if (spend) {
    await User.updateOne(
      { _id: user._id },
      { $set: { 'passwordReset.otpHash': null, 'passwordReset.expiresAt': null, 'passwordReset.attempts': 0 } }
    );
  }
  return user;
}

async function verifyResetOtp({ email, otp }) {
  await consumeCode(email, otp, { spend: false });
  return { valid: true };
}

async function resetPassword({ email, otp, password }) {
  assertPassword(password);
  const user = await consumeCode(email, otp, { spend: true });
  user.passwordHash = await bcrypt.hash(String(password), 10);
  await user.save();
  return { message: 'Password reset successful' };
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
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  changePassword,
  updateProfile,
  publicUser,
  normPhone,
  MOBILE,
  EMAIL
};
