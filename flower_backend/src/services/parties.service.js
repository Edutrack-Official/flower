const { Customer, Vendor, Product, Order, Purchase, Payment } = require('../models');
const { httpError } = require('../utils/http');
const { parsePrice } = require('../utils/money');
const { audit, partyTotals, accountOf, allocate } = require('./ledger.service');
const { MOBILE, normPhone } = require('./auth.service');
const { escapeRegex } = require('./products.service');

/**
 * Customers (who buy, often collecting by lorry) and vendors (who supply).
 * Both carry a running account; see ledger.service for how it is counted.
 */

const KINDS = {
  customer: { Model: Customer, label: 'Customer', Bill: Order, billKey: 'customerId' },
  vendor: { Model: Vendor, label: 'Vendor', Bill: Purchase, billKey: 'vendorId' }
};

async function partyFields(kind, body) {
  const name = String(body.name || '').trim();
  const phone = normPhone(body.phone);
  if (!name) throw httpError(400, 'Name is required');
  if (!MOBILE.test(phone)) throw httpError(400, 'Enter a valid 10-digit phone number');
  const fields = {
    name,
    phone,
    address: String(body.address || '').trim(),
    openingBalance: parsePrice(body.openingBalance, 'Opening balance', { allowNegative: true }),
    notes: String(body.notes || '').trim()
  };
  if (kind === 'customer') {
    fields.lorryNumber = String(body.lorryNumber || '').trim().toUpperCase().replace(/\s+/g, ' ');
  } else {
    const ids = Array.isArray(body.productIds) ? [...new Set(body.productIds.map(String))] : [];
    const found = await Product.countDocuments({ _id: { $in: ids } });
    if (found !== ids.length) throw httpError(400, 'One of the chosen products no longer exists');
    fields.productIds = ids;
  }
  return fields;
}

async function listParties(kind, { q, withBalance } = {}) {
  const { Model } = KINDS[kind];
  const filter = {};
  if (q) {
    const rx = { $regex: escapeRegex(String(q).trim()), $options: 'i' };
    filter.$or = [{ name: rx }, { phone: rx }, ...(kind === 'customer' ? [{ lorryNumber: rx }] : [])];
  }
  let query = Model.find(filter).sort({ name: 1 });
  if (kind === 'vendor') query = query.populate('productIds', 'name unit');
  const parties = await query.lean();
  if (withBalance === 'false') return parties;
  const totals = await partyTotals(kind, parties.map((p) => p._id));
  return parties.map((p) => ({ ...p, ...accountOf(p, totals) }));
}

async function createParty(kind, user, body) {
  const { Model, label } = KINDS[kind];
  const party = await Model.create(await partyFields(kind, body));
  await audit(user, `${kind}.create`, label, party._id, { name: party.name });
  return party;
}

async function updateParty(kind, user, id, body) {
  const { Model, label } = KINDS[kind];
  const party = await Model.findById(id);
  if (!party) throw httpError(404, `${label} not found`);
  const before = party.openingBalance;
  Object.assign(party, await partyFields(kind, body));
  await party.save();
  await audit(user, `${kind}.update`, label, party._id, {
    name: party.name,
    ...(before !== party.openingBalance ? { openingBalance: { from: before, to: party.openingBalance } } : {})
  });
  return party;
}

/** Master data only: a party with any bill or payment stays, so the books still add up. */
async function deleteParty(kind, user, id) {
  const { Model, label, Bill, billKey } = KINDS[kind];
  const party = await Model.findById(id);
  if (!party) throw httpError(404, `${label} not found`);
  const [billed, paid] = await Promise.all([Bill.exists({ [billKey]: party._id }), Payment.exists({ party: kind, partyId: party._id })]);
  if (billed || paid) {
    throw httpError(409, `${party.name} has ${kind === 'customer' ? 'orders' : 'purchases'} or payments recorded, so they cannot be deleted.`);
  }
  await party.deleteOne();
  await audit(user, `${kind}.delete`, label, party._id, { name: party.name });
  return { ok: true };
}

/** One party's account: summary, every bill with its paid status, and every payment. */
async function getParty(kind, id) {
  const { Model, label, Bill, billKey } = KINDS[kind];
  let query = Model.findById(id);
  if (kind === 'vendor') query = query.populate('productIds', 'name unit category');
  const party = await query.lean();
  if (!party) throw httpError(404, `${label} not found`);

  const [bills, payments, totals] = await Promise.all([
    Bill.find({ [billKey]: party._id }).sort({ date: -1, createdAt: -1 }).lean(),
    Payment.find({ party: kind, partyId: party._id }).sort({ date: -1, createdAt: -1 }).lean(),
    partyTotals(kind, [party._id])
  ]);
  const account = accountOf(party, totals);
  const live = kind === 'customer' ? (b) => b.status !== 'cancelled' : (b) => !b.voided;
  const allocated = new Map(allocate(bills.filter(live), party.openingBalance, account.totalPaid).map((b) => [String(b._id), b]));

  return {
    [kind]: party,
    account,
    [kind === 'customer' ? 'orders' : 'purchases']: bills.map((b) => allocated.get(String(b._id)) || b),
    payments
  };
}

module.exports = { listParties, createParty, updateParty, deleteParty, getParty };
