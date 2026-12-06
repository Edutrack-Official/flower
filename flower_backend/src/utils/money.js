const { httpError } = require('./http');

/**
 * Money, quantity and date arithmetic. Amounts are rupees with paise as two
 * decimals; every computed figure is rounded to paise here, once, so totals
 * never drift by a floating-point hair.
 *
 * Dates that are "a day" (order date, payment date) are stored as midnight UTC
 * of that calendar day, so no timezone can move a sale to the day before.
 */

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const round3 = (n) => Math.round((Number(n) + Number.EPSILON) * 1000) / 1000;

const DAY_MS = 86400000;

/** For messages: ₹1,20,000.50 */
const inr = (n) => '₹' + round2(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** Positive amount, at most two decimals. */
function parseAmount(value, label = 'Amount') {
  const n = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(n) || n <= 0) {
    throw httpError(400, `${label} must be greater than zero`);
  }
  if (Math.abs(round2(n) - n) > 1e-9) throw httpError(400, `${label} can have at most two decimals`);
  return round2(n);
}

/** Zero or more, at most two decimals — prices and opening balances. */
function parsePrice(value, label = 'Price', { allowNegative = false } = {}) {
  const n = Number(value === '' || value === undefined || value === null ? 0 : value);
  if (!Number.isFinite(n)) throw httpError(400, `${label} must be a number`);
  if (!allowNegative && n < 0) throw httpError(400, `${label} cannot be negative`);
  if (Math.abs(round2(n) - n) > 1e-9) throw httpError(400, `${label} can have at most two decimals`);
  return round2(n);
}

/** Positive quantity, at most three decimals (2.375 kg). */
function parseQuantity(value, label = 'Quantity') {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw httpError(400, `${label} must be greater than zero`);
  if (Math.abs(round3(n) - n) > 1e-9) throw httpError(400, `${label} can have at most three decimals`);
  return round3(n);
}

/** Today's calendar date in India, as a UTC-midnight Date. */
function todayIST() {
  const ist = new Date(Date.now() + 5.5 * 3600000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

/** `YYYY-MM-DD` → UTC-midnight Date. Future dates are refused: business is recorded after it happens. */
function parseDay(value, label = 'Date', { allowFuture = false } = {}) {
  if (!value) throw httpError(400, `${label} is required`);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (!m) throw httpError(400, `${label} must be a date`);
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (Number.isNaN(d.getTime()) || d.getUTCDate() !== +m[3]) throw httpError(400, `${label} is not a valid date`);
  if (!allowFuture && d > todayIST()) throw httpError(400, `${label} cannot be in the future`);
  return d;
}

/**
 * `?from=YYYY-MM-DD&to=YYYY-MM-DD` → a Mongo date filter, both ends inclusive.
 * Either end may be left out; nothing given means all time.
 */
function parseRange({ from, to } = {}) {
  const range = {};
  if (from) range.$gte = parseDay(from, 'From date', { allowFuture: true });
  if (to) range.$lt = new Date(parseDay(to, 'To date', { allowFuture: true }).getTime() + DAY_MS);
  if (range.$gte && range.$lt && range.$gte >= range.$lt) throw httpError(400, 'From date must be on or before To date');
  return Object.keys(range).length ? range : null;
}

const isoDay = (d) => new Date(d).toISOString().slice(0, 10);

module.exports = {
  round2,
  round3,
  inr,
  parseAmount,
  parsePrice,
  parseQuantity,
  parseDay,
  parseRange,
  todayIST,
  isoDay,
  DAY_MS
};
