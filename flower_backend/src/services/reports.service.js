const mongoose = require('mongoose');
const { Order, Purchase, Payment, Expense, Customer, Vendor, EXPENSE_CATEGORIES } = require('../models');
const { httpError } = require('../utils/http');
const { round2, parseRange, todayIST, DAY_MS } = require('../utils/money');
const { partyTotals, accountOf, liveOrder, notVoided, withPayStatus } = require('./ledger.service');

/**
 * Dashboard and reports.
 *
 * Profit is trading profit: Sales − Purchases − Expenses for the period.
 * Flowers are perishable and no stock is carried from day to day, so what was
 * bought in a period is what was sold in it. Sales are every order that is not
 * cancelled (pending and delivered alike — both are billed to the customer).
 */

const sum = async (Model, match, field = '$amount') => {
  const [row] = await Model.aggregate([{ $match: match }, { $group: { _id: null, total: { $sum: field }, count: { $sum: 1 } } }]);
  return { total: round2((row && row.total) || 0), count: (row && row.count) || 0 };
};

const inRange = (range) => (range ? { date: range } : {});

/** `period` = today | week | month | all, or a custom from/to. */
function periodRange({ period, from, to }) {
  if (from || to) return parseRange({ from, to });
  const today = todayIST();
  if (period === 'today') return { $gte: today, $lt: new Date(today.getTime() + DAY_MS) };
  if (period === 'week') return { $gte: new Date(today.getTime() - 6 * DAY_MS), $lt: new Date(today.getTime() + DAY_MS) };
  if (period === 'month') return { $gte: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)), $lt: new Date(today.getTime() + DAY_MS) };
  return null;
}

/** Everyone with a non-zero balance, largest first, plus totals. */
async function outstandingFor(kind) {
  const Model = kind === 'customer' ? Customer : Vendor;
  const parties = await Model.find({}, 'name phone lorryNumber openingBalance').lean();
  const totals = await partyTotals(kind);
  const rows = parties
    .map((p) => ({ ...p, ...accountOf(p, totals) }))
    .filter((p) => p.outstanding !== 0)
    .sort((a, b) => b.outstanding - a.outstanding);
  return {
    rows,
    totalDue: round2(rows.filter((r) => r.outstanding > 0).reduce((s, r) => s + r.outstanding, 0)),
    totalAdvance: round2(rows.filter((r) => r.outstanding < 0).reduce((s, r) => s - r.outstanding, 0))
  };
}

async function dashboard(query) {
  const range = periodRange({ period: query.period || 'month', from: query.from, to: query.to });
  const [sales, purchases, expenses, received, paidOut, customers, vendors, pending, recentOrders] = await Promise.all([
    sum(Order, { ...liveOrder, ...inRange(range) }, '$total'),
    sum(Purchase, { ...notVoided, ...inRange(range) }, '$total'),
    sum(Expense, { ...notVoided, ...inRange(range) }),
    sum(Payment, { ...notVoided, party: 'customer', ...inRange(range) }),
    sum(Payment, { ...notVoided, party: 'vendor', ...inRange(range) }),
    outstandingFor('customer'),
    outstandingFor('vendor'),
    Order.countDocuments({ status: 'pending' }),
    Order.find().sort({ date: -1, createdAt: -1 }).limit(6).lean()
  ]);

  return {
    range: range ? { from: range.$gte || null, to: range.$lt ? new Date(range.$lt.getTime() - DAY_MS) : null } : null,
    sales,
    purchases,
    expenses,
    received,
    paidOut,
    profit: {
      sales: sales.total,
      purchases: purchases.total,
      expenses: expenses.total,
      gross: round2(sales.total - purchases.total),
      net: round2(sales.total - purchases.total - expenses.total)
    },
    customerOutstanding: { total: customers.totalDue, advance: customers.totalAdvance, top: customers.rows.filter((r) => r.outstanding > 0).slice(0, 5) },
    vendorOutstanding: { total: vendors.totalDue, advance: vendors.totalAdvance, top: vendors.rows.filter((r) => r.outstanding > 0).slice(0, 5) },
    pendingOrders: pending,
    recentOrders: await withPayStatus('customer', recentOrders)
  };
}

/** Bills grouped by party, product and day — shared by the sales and purchase reports. */
async function billReport(kind, query) {
  const range = parseRange(query);
  const Bill = kind === 'sales' ? Order : Purchase;
  const partyKey = kind === 'sales' ? '$customerId' : '$vendorId';
  const partyName = kind === 'sales' ? '$customerName' : '$vendorName';
  const match = { ...(kind === 'sales' ? liveOrder : notVoided), ...inRange(range) };
  const partyFilter = kind === 'sales' ? query.customerId : query.vendorId;
  if (partyFilter) {
    if (!mongoose.isValidObjectId(partyFilter)) throw httpError(400, 'Invalid id');
    match[kind === 'sales' ? 'customerId' : 'vendorId'] = new mongoose.Types.ObjectId(String(partyFilter));
  }

  const [totals, byParty, byProduct, byDay] = await Promise.all([
    sum(Bill, match, '$total'),
    Bill.aggregate([
      { $match: match },
      { $group: { _id: partyKey, name: { $last: partyName }, bills: { $sum: 1 }, total: { $sum: '$total' } } },
      { $sort: { total: -1 } }
    ]),
    Bill.aggregate([
      { $match: match },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.productId',
          name: { $last: '$items.name' },
          unit: { $last: '$items.unit' },
          quantity: { $sum: '$items.quantity' },
          amount: { $sum: '$items.amount' }
        }
      },
      { $sort: { amount: -1 } }
    ]),
    Bill.aggregate([
      { $match: match },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } }, bills: { $sum: 1 }, total: { $sum: '$total' } } },
      { $sort: { _id: 1 } }
    ])
  ]);

  const r = (rows, fields) => rows.map((x) => ({ ...x, ...Object.fromEntries(fields.map((f) => [f, f === 'quantity' ? Math.round(x[f] * 1000) / 1000 : round2(x[f])])) }));
  return {
    total: totals.total,
    count: totals.count,
    byParty: r(byParty, ['total']),
    byProduct: r(byProduct, ['quantity', 'amount']),
    byDay: r(byDay, ['total']).map((d) => ({ date: d._id, bills: d.bills, total: d.total }))
  };
}

async function outstandingReport() {
  const [customers, vendors] = await Promise.all([outstandingFor('customer'), outstandingFor('vendor')]);
  return { customers, vendors };
}

/** Sales, purchases and expenses for the range, broken down by day (≤ 62 days) or month. */
async function profitReport(query) {
  const range = parseRange(query);
  const spanDays = range && range.$gte && range.$lt ? (range.$lt - range.$gte) / DAY_MS : Infinity;
  const format = spanDays <= 62 ? '%Y-%m-%d' : '%Y-%m';
  const group = (Model, match, field) =>
    Model.aggregate([
      { $match: { ...match, ...inRange(range) } },
      { $group: { _id: { $dateToString: { format, date: '$date' } }, total: { $sum: field } } }
    ]);

  const [sales, purchases, expenses, byCategory] = await Promise.all([
    group(Order, liveOrder, '$total'),
    group(Purchase, notVoided, '$total'),
    group(Expense, notVoided, '$amount'),
    Expense.aggregate([{ $match: { ...notVoided, ...inRange(range) } }, { $group: { _id: '$category', total: { $sum: '$amount' } } }])
  ]);

  const periods = [...new Set([...sales, ...purchases, ...expenses].map((x) => x._id))].sort();
  const pick = (rows, p) => round2((rows.find((x) => x._id === p) || {}).total || 0);
  const rows = periods.map((p) => {
    const s = pick(sales, p);
    const pu = pick(purchases, p);
    const e = pick(expenses, p);
    return { period: p, sales: s, purchases: pu, expenses: e, gross: round2(s - pu), net: round2(s - pu - e) };
  });
  const total = (k) => round2(rows.reduce((acc, x) => acc + x[k], 0));

  return {
    granularity: format === '%Y-%m' ? 'month' : 'day',
    rows,
    totals: { sales: total('sales'), purchases: total('purchases'), expenses: total('expenses'), gross: total('gross'), net: total('net') },
    expensesByCategory: EXPENSE_CATEGORIES.map((c) => ({ category: c, total: round2((byCategory.find((x) => x._id === c) || {}).total || 0) })).filter(
      (c) => c.total > 0
    )
  };
}

module.exports = { dashboard, billReport, outstandingReport, profitReport };
