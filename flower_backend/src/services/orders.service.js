const { Order, Customer, Vendor, Product, Purchase, nextNo } = require('../models');
const mongoose = require('mongoose');
const { httpError } = require('../utils/http');
const { parseDay, parseRange, todayIST, round3 } = require('../utils/money');
const { audit, voidStamp, buildLines, withPayStatus } = require('./ledger.service');
const { escapeRegex } = require('./products.service');

/**
 * Customer orders (sales). Pending → Delivered, or Cancelled with a reason.
 *
 * A pending or delivered order is a bill on the customer's account the moment
 * it is created; a cancelled one stops counting. Only a pending order can be
 * edited — once delivered, a mistake is fixed by cancelling and re-entering.
 */

async function orderFields(body) {
  const customer = await Customer.findById(body.customerId).lean().catch(() => null);
  if (!customer) throw httpError(400, 'Choose a customer');
  const { lines, total } = await buildLines(body.items, 'sellingPrice');
  const lorry = body.lorryNumber === undefined ? customer.lorryNumber : body.lorryNumber;
  return {
    customerId: customer._id,
    customerName: customer.name,
    date: body.date ? parseDay(body.date, 'Order date') : todayIST(),
    lorryNumber: String(lorry || '').trim().toUpperCase().replace(/\s+/g, ' '),
    items: lines,
    total,
    notes: String(body.notes || '').trim()
  };
}

async function listOrders({ status, customerId, from, to, q, limit } = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (customerId) filter.customerId = customerId;
  const range = parseRange({ from, to });
  if (range) filter.date = range;
  if (q) {
    const rx = { $regex: escapeRegex(String(q).trim()), $options: 'i' };
    filter.$or = [{ orderNo: rx }, { customerName: rx }, { lorryNumber: rx }];
  }
  const max = Math.min(Number(limit) || 500, 2000);
  const orders = await Order.find(filter).sort({ date: -1, createdAt: -1 }).limit(max).lean();
  return withPurchases(await withPayStatus('customer', orders));
}

/**
 * Add `purchases: [{ _id, purchaseNo }]` — the live purchases raised from each
 * order — so the history shows what has already been bought for it.
 */
async function withPurchases(orders) {
  if (!orders.length) return orders;
  const purchases = await Purchase.find(
    { sourceOrderIds: { $in: orders.map((o) => o._id) }, 'voided.at': { $exists: false } },
    'purchaseNo sourceOrderIds'
  ).lean();
  return orders.map((o) => ({
    ...o,
    purchases: purchases
      .filter((p) => p.sourceOrderIds.some((id) => String(id) === String(o._id)))
      .map((p) => ({ _id: p._id, purchaseNo: p.purchaseNo }))
  }));
}

/**
 * What must be bought to fill some orders: each product's total quantity
 * across them, at its current purchase price, and the vendors ranked by how
 * many of those products they supply. Feeds the Add Purchase form.
 */
async function orderDemand({ ids } = {}) {
  const list = [...new Set(String(ids || '').split(',').map((s) => s.trim()).filter(Boolean))];
  if (!list.length) throw httpError(400, 'Choose at least one order');
  if (list.length > 200) throw httpError(400, 'Choose at most 200 orders at a time');
  if (!list.every((id) => mongoose.isValidObjectId(id))) throw httpError(400, 'Invalid id');

  const orders = await Order.find({ _id: { $in: list } }).sort({ date: 1, createdAt: 1 }).lean();
  if (orders.length !== list.length) throw httpError(404, 'One of the chosen orders no longer exists');
  const cancelled = orders.find((o) => o.status === 'cancelled');
  if (cancelled) throw httpError(400, `${cancelled.orderNo} is cancelled, so nothing needs buying for it`);

  const byProduct = new Map();
  for (const o of orders) {
    for (const l of o.items) {
      const k = String(l.productId);
      const row = byProduct.get(k) || { productId: l.productId, name: l.name, unit: l.unit, quantity: 0, orderNos: [] };
      row.quantity = round3(row.quantity + l.quantity);
      if (!row.orderNos.includes(o.orderNo)) row.orderNos.push(o.orderNo);
      byProduct.set(k, row);
    }
  }
  const productIds = [...byProduct.keys()];
  const [products, vendors, withP] = await Promise.all([
    Product.find({ _id: { $in: productIds } }, 'name unit purchasePrice').lean(),
    Vendor.find({ productIds: { $in: productIds } }, 'name phone productIds').lean(),
    withPurchases(orders)
  ]);
  const price = new Map(products.map((p) => [String(p._id), p.purchasePrice]));

  const lines = [...byProduct.values()]
    .map((r) => ({ ...r, purchasePrice: price.get(String(r.productId)) ?? 0 }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const suggestedVendors = vendors
    .map((v) => {
      const covers = v.productIds.map(String).filter((id) => byProduct.has(id));
      return { _id: v._id, name: v.name, phone: v.phone, covers, coverCount: covers.length };
    })
    .sort((a, b) => b.coverCount - a.coverCount || a.name.localeCompare(b.name));

  return {
    orders: withP.map((o) => ({
      _id: o._id,
      orderNo: o.orderNo,
      customerName: o.customerName,
      date: o.date,
      status: o.status,
      total: o.total,
      purchases: o.purchases
    })),
    lines,
    suggestedVendors
  };
}

async function getOrder(id) {
  const order = await Order.findById(id).lean();
  if (!order) throw httpError(404, 'Order not found');
  const [withStatus] = await withPurchases(await withPayStatus('customer', [order]));
  const customer = await Customer.findById(order.customerId, 'name phone address lorryNumber').lean();
  return { order: withStatus, customer };
}

async function createOrder(user, body) {
  const fields = await orderFields(body);
  const status = body.status === 'delivered' ? 'delivered' : 'pending';
  const order = await Order.create({
    ...fields,
    orderNo: await nextNo('order', 'SO'),
    status,
    ...(status === 'delivered' ? { deliveredAt: new Date(), deliveredByName: user.name } : {}),
    recordedBy: user._id,
    recordedByName: user.name
  });
  await audit(user, 'order.create', 'Order', order._id, { orderNo: order.orderNo, total: order.total, status });
  return order;
}

async function updateOrder(user, id, body) {
  const order = await Order.findById(id);
  if (!order) throw httpError(404, 'Order not found');
  if (order.status !== 'pending') throw httpError(400, 'Only a pending order can be edited');
  const before = order.total;
  Object.assign(order, await orderFields(body));
  await order.save();
  await audit(user, 'order.update', 'Order', order._id, { orderNo: order.orderNo, total: { from: before, to: order.total } });
  return order;
}

async function deliverOrder(user, id) {
  const order = await Order.findOneAndUpdate(
    { _id: id, status: 'pending' },
    { $set: { status: 'delivered', deliveredAt: new Date(), deliveredByName: user.name } },
    { new: true }
  );
  if (!order) throw httpError(400, 'Only a pending order can be marked delivered');
  await audit(user, 'order.deliver', 'Order', order._id, { orderNo: order.orderNo });
  return order;
}

async function cancelOrder(user, id, { reason }) {
  const stamp = voidStamp(user, reason, 'cancelling');
  const order = await Order.findOneAndUpdate(
    { _id: id, status: { $ne: 'cancelled' } },
    { $set: { status: 'cancelled', cancelled: stamp } },
    { new: true }
  );
  if (!order) throw httpError(400, 'This order is already cancelled');
  await audit(user, 'order.cancel', 'Order', order._id, { orderNo: order.orderNo, total: order.total, reason: stamp.reason });
  return order;
}

module.exports = { listOrders, orderDemand, getOrder, createOrder, updateOrder, deliverOrder, cancelOrder };
