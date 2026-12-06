const mongoose = require('mongoose');
const { Purchase, Vendor, Order, nextNo } = require('../models');
const { httpError } = require('../utils/http');
const { parseDay, parseRange, todayIST } = require('../utils/money');
const { audit, voidStamp, buildLines, withPayStatus } = require('./ledger.service');
const { escapeRegex } = require('./products.service');

/**
 * Stock bought from vendors. A purchase is a bill on the vendor's account; a
 * mistake is voided with a reason and re-entered, never edited in place.
 */

async function listPurchases({ vendorId, from, to, q, payStatus, includeVoided, limit } = {}) {
  const filter = {};
  if (vendorId) filter.vendorId = vendorId;
  if (includeVoided !== 'true') filter['voided.at'] = { $exists: false };
  const range = parseRange({ from, to });
  if (range) filter.date = range;
  if (q) {
    const rx = { $regex: escapeRegex(String(q).trim()), $options: 'i' };
    filter.$or = [{ purchaseNo: rx }, { vendorName: rx }, { billNo: rx }, { sourceOrderNos: rx }];
  }
  const max = Math.min(Number(limit) || 500, 2000);
  const purchases = await withPayStatus('vendor', await Purchase.find(filter).sort({ date: -1, createdAt: -1 }).limit(max).lean());
  return payStatus ? purchases.filter((p) => !p.voided && p.payStatus === payStatus) : purchases;
}

async function getPurchase(id) {
  const purchase = await Purchase.findById(id).lean();
  if (!purchase) throw httpError(404, 'Purchase not found');
  const [withStatus] = await withPayStatus('vendor', [purchase]);
  const vendor = await Vendor.findById(purchase.vendorId, 'name phone address').lean();
  return { purchase: withStatus, vendor };
}

async function createPurchase(user, body) {
  const vendor = await Vendor.findById(body.vendorId).lean().catch(() => null);
  if (!vendor) throw httpError(400, 'Choose a vendor');
  const { lines, total } = await buildLines(body.items, 'purchasePrice');
  const sources = await sourceOrders(body.sourceOrderIds);

  const purchase = await Purchase.create({
    purchaseNo: await nextNo('purchase', 'PU'),
    vendorId: vendor._id,
    vendorName: vendor.name,
    date: body.date ? parseDay(body.date, 'Purchase date') : todayIST(),
    billNo: String(body.billNo || '').trim(),
    sourceOrderIds: sources.map((o) => o._id),
    sourceOrderNos: sources.map((o) => o.orderNo),
    items: lines,
    total,
    notes: String(body.notes || '').trim(),
    recordedBy: user._id,
    recordedByName: user.name
  });
  await audit(user, 'purchase.create', 'Purchase', purchase._id, { purchaseNo: purchase.purchaseNo, total });
  return purchase;
}

/** The orders a purchase is raised for: optional, must exist and not be cancelled. */
async function sourceOrders(ids) {
  if (ids === undefined || ids === null || (Array.isArray(ids) && ids.length === 0)) return [];
  if (!Array.isArray(ids) || ids.length > 200) throw httpError(400, 'Source orders must be a list of at most 200 orders');
  const unique = [...new Set(ids.map(String))];
  if (!unique.every((id) => mongoose.isValidObjectId(id))) throw httpError(400, 'Invalid order id');
  const orders = await Order.find({ _id: { $in: unique } }, 'orderNo status date').sort({ date: 1, orderNo: 1 }).lean();
  if (orders.length !== unique.length) throw httpError(400, 'One of the source orders no longer exists');
  const cancelled = orders.find((o) => o.status === 'cancelled');
  if (cancelled) throw httpError(400, `${cancelled.orderNo} is cancelled`);
  return orders;
}

async function voidPurchase(user, id, { reason }) {
  const stamp = voidStamp(user, reason);
  const purchase = await Purchase.findOneAndUpdate(
    { _id: id, 'voided.at': { $exists: false } },
    { $set: { voided: stamp } },
    { new: true }
  );
  if (!purchase) throw httpError(400, 'This purchase is already voided');
  await audit(user, 'purchase.void', 'Purchase', purchase._id, { purchaseNo: purchase.purchaseNo, total: purchase.total, reason: stamp.reason });
  return purchase;
}

module.exports = { listPurchases, getPurchase, createPurchase, voidPurchase };
