const { Payment, Customer, Vendor, nextNo } = require('../models');
const { httpError } = require('../utils/http');
const { inr, parseAmount, parseDay, parseRange, todayIST } = require('../utils/money');
const { audit, voidStamp, parseMode, partyTotals, accountOf } = require('./ledger.service');
const { escapeRegex } = require('./products.service');

/**
 * Money received from customers (`RC-0001` receipts) and paid to vendors
 * (`VP-0001`). A payment settles the account, partly or fully; it can never
 * be more than the party owes, so an account is not pushed into credit by a
 * typo.
 */

const KIND = {
  customer: { Model: Customer, label: 'Customer', prefix: 'RC', verb: 'owes you' },
  vendor: { Model: Vendor, label: 'Vendor', prefix: 'VP', verb: 'is owed' }
};

function kindOf(party) {
  if (!KIND[party]) throw httpError(400, 'Payment must be for a customer or a vendor');
  return KIND[party];
}

async function balanceOf(party, doc) {
  return accountOf(doc, await partyTotals(party, [doc._id]));
}

async function listPayments(party, { partyId, from, to, mode, q, includeVoided } = {}) {
  kindOf(party);
  const filter = { party };
  if (partyId) filter.partyId = partyId;
  if (mode) filter.mode = mode;
  if (includeVoided !== 'true') filter['voided.at'] = { $exists: false };
  const range = parseRange({ from, to });
  if (range) filter.date = range;
  if (q) {
    const rx = { $regex: escapeRegex(String(q).trim()), $options: 'i' };
    filter.$or = [{ paymentNo: rx }, { partyName: rx }, { reference: rx }];
  }
  return Payment.find(filter).sort({ date: -1, createdAt: -1 }).limit(2000).lean();
}

/** One payment with the party's details and current balance — everything a printed receipt needs. */
async function getPayment(id) {
  const payment = await Payment.findById(id).lean();
  if (!payment) throw httpError(404, 'Payment not found');
  const { Model } = kindOf(payment.party);
  const party = await Model.findById(payment.partyId).lean();
  return {
    payment,
    party: party && { _id: party._id, name: party.name, phone: party.phone, address: party.address, lorryNumber: party.lorryNumber },
    account: party ? await balanceOf(payment.party, party) : null
  };
}

async function createPayment(party, user, body) {
  const { Model, label, prefix, verb } = kindOf(party);
  const doc = await Model.findById(body.partyId).lean().catch(() => null);
  if (!doc) throw httpError(400, `Choose a ${label.toLowerCase()}`);
  const amount = parseAmount(body.amount);
  const date = body.date ? parseDay(body.date, 'Payment date') : todayIST();
  const mode = parseMode(body.mode);

  const { outstanding } = await balanceOf(party, doc);
  if (outstanding <= 0) throw httpError(400, `Nothing is outstanding for ${doc.name}`);
  if (amount > outstanding) throw httpError(400, `${doc.name} ${verb} only ${inr(outstanding)}`);

  const payment = await Payment.create({
    paymentNo: await nextNo(`payment-${party}`, prefix),
    party,
    partyId: doc._id,
    partyName: doc.name,
    amount,
    date,
    mode,
    reference: String(body.reference || '').trim(),
    notes: String(body.notes || '').trim(),
    recordedBy: user._id,
    recordedByName: user.name
  });
  await audit(user, `payment.${party}.add`, 'Payment', payment._id, { paymentNo: payment.paymentNo, amount, mode });
  return payment;
}

async function voidPayment(user, id, { reason }) {
  const stamp = voidStamp(user, reason);
  const payment = await Payment.findOneAndUpdate(
    { _id: id, 'voided.at': { $exists: false } },
    { $set: { voided: stamp } },
    { new: true }
  );
  if (!payment) throw httpError(400, 'This payment is already voided');
  await audit(user, `payment.${payment.party}.void`, 'Payment', payment._id, {
    paymentNo: payment.paymentNo,
    amount: payment.amount,
    reason: stamp.reason
  });
  return payment;
}

module.exports = { listPayments, getPayment, createPayment, voidPayment };
