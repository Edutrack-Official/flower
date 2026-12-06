const mongoose = require('mongoose');
const { AuditLog, Customer, Vendor, Product, Order, Purchase, Payment, PAYMENT_MODES } = require('../models');
const { httpError } = require('../utils/http');
const { round2, parsePrice, parseQuantity } = require('../utils/money');

/**
 * What every money service shares: the audit trail, voiding, and the running
 * account of each customer and vendor.
 *
 * A party's balance is a running account, as a trader keeps it in a book:
 *
 *   outstanding = opening balance + bills − payments
 *
 * Bills are a customer's non-cancelled orders or a vendor's non-voided
 * purchases. A negative outstanding is an advance.
 */

async function audit(user, action, entity, entityId, details) {
  await AuditLog.create({ by: user && user._id, byName: user && user.name, action, entity, entityId, details });
}

function voidStamp(user, reason, verb = 'voiding') {
  const text = String(reason || '').trim();
  if (!text) throw httpError(400, `Give a reason for ${verb} this record`);
  return { at: new Date(), by: user._id, byName: user.name, reason: text };
}

function parseMode(mode) {
  if (!PAYMENT_MODES.includes(mode)) throw httpError(400, `Choose a payment mode: ${PAYMENT_MODES.join(', ')}`);
  return mode;
}

const liveOrder = { status: { $ne: 'cancelled' } };
const notVoided = { 'voided.at': { $exists: false } };

/** Billed and paid per party id, as `Map<id, { billed, paid }>`. */
async function partyTotals(kind, ids) {
  // Aggregations do not cast, so string ids must become ObjectIds here.
  const scope = ids ? { $in: ids.map((id) => new mongoose.Types.ObjectId(String(id))) } : { $exists: true };
  const [bills, paid] = await Promise.all([
    kind === 'customer'
      ? Order.aggregate([{ $match: { ...liveOrder, customerId: scope } }, { $group: { _id: '$customerId', total: { $sum: '$total' }, count: { $sum: 1 } } }])
      : Purchase.aggregate([{ $match: { ...notVoided, vendorId: scope } }, { $group: { _id: '$vendorId', total: { $sum: '$total' }, count: { $sum: 1 } } }]),
    Payment.aggregate([
      { $match: { ...notVoided, party: kind, partyId: scope } },
      { $group: { _id: '$partyId', total: { $sum: '$amount' } } }
    ])
  ]);

  const map = new Map();
  const slot = (id) => {
    const k = String(id);
    if (!map.has(k)) map.set(k, { billed: 0, bills: 0, paid: 0 });
    return map.get(k);
  };
  for (const b of bills) Object.assign(slot(b._id), { billed: round2(b.total), bills: b.count });
  for (const p of paid) slot(p._id).paid = round2(p.total);
  return map;
}

/** The account summary for one party document. */
function accountOf(party, totals) {
  const t = totals.get(String(party._id)) || { billed: 0, bills: 0, paid: 0 };
  const opening = round2(party.openingBalance || 0);
  return {
    openingBalance: opening,
    totalBilled: t.billed,
    billCount: t.bills,
    totalPaid: t.paid,
    outstanding: round2(opening + t.billed - t.paid)
  };
}

/**
 * Which bills the payments have covered, oldest first.
 *
 * Payments settle the account, not a named bill, so a bill's paid status is
 * derived: the money paid goes first to the opening balance, then to each bill
 * in date order. An advance (negative opening balance) counts as money paid.
 *
 * Returns the bills with `paid`, `balance` and `payStatus` added.
 */
function allocate(bills, openingBalance, totalPaid) {
  let left = round2(totalPaid - (openingBalance || 0));
  const sorted = [...bills].sort((a, b) => a.date - b.date || a.createdAt - b.createdAt);
  const byId = new Map();
  for (const bill of sorted) {
    const paid = round2(Math.max(0, Math.min(left, bill.total)));
    left = round2(left - paid);
    const balance = round2(bill.total - paid);
    byId.set(String(bill._id), { paid, balance, payStatus: balance === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid' });
  }
  return bills.map((b) => ({ ...b, ...byId.get(String(b._id)) }));
}

/**
 * Add `paid`, `balance` and `payStatus` to a page of bills. Each bill's status
 * depends on every older bill of the same party, so the party's whole live
 * history is allocated, not just the bills on the page.
 */
async function withPayStatus(kind, bills) {
  const Party = kind === 'customer' ? Customer : Vendor;
  const Bill = kind === 'customer' ? Order : Purchase;
  const key = kind === 'customer' ? 'customerId' : 'vendorId';
  const ids = [...new Set(bills.map((b) => String(b[key])))];
  if (!ids.length) return bills;

  const live = kind === 'customer' ? liveOrder : notVoided;
  const [parties, history, totals] = await Promise.all([
    Party.find({ _id: { $in: ids } }, 'openingBalance').lean(),
    Bill.find({ ...live, [key]: { $in: ids } }, `_id date createdAt total ${key}`).lean(),
    partyTotals(kind, ids)
  ]);

  const status = new Map();
  for (const party of parties) {
    const own = history.filter((b) => String(b[key]) === String(party._id));
    const t = totals.get(String(party._id)) || { paid: 0 };
    for (const b of allocate(own, party.openingBalance, t.paid)) status.set(String(b._id), b);
  }
  return bills.map((b) => {
    const s = status.get(String(b._id));
    return s ? { ...b, paid: s.paid, balance: s.balance, payStatus: s.payStatus } : b;
  });
}

/**
 * Validate bill lines and copy each product's name and unit onto them.
 * `rate` defaults to the product's selling or purchase price.
 */
async function buildLines(items, priceField) {
  if (!Array.isArray(items) || items.length === 0) throw httpError(400, 'Add at least one product');
  if (items.length > 100) throw httpError(400, 'A bill can have at most 100 lines');
  const ids = items.map((i) => String((i && i.productId) || ''));
  const products = await Product.find({ _id: { $in: ids.filter((id) => /^[a-f0-9]{24}$/i.test(id)) } }).lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const lines = items.map((item, n) => {
    const product = byId.get(ids[n]);
    if (!product) throw httpError(400, `Line ${n + 1}: choose a product`);
    const label = `Line ${n + 1} (${product.name})`;
    const quantity = parseQuantity(item.quantity, `${label}: quantity`);
    const rate =
      item.rate === undefined || item.rate === '' ? product[priceField] : parsePrice(item.rate, `${label}: rate`);
    if (!(rate > 0)) throw httpError(400, `${label}: rate must be greater than zero`);
    return { productId: product._id, name: product.name, unit: product.unit, quantity, rate, amount: round2(quantity * rate) };
  });
  return { lines, total: round2(lines.reduce((s, l) => s + l.amount, 0)) };
}

module.exports = {
  audit,
  voidStamp,
  parseMode,
  partyTotals,
  accountOf,
  allocate,
  withPayStatus,
  buildLines,
  liveOrder,
  notVoided
};
