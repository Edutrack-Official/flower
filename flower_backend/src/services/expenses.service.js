const { Expense, EXPENSE_CATEGORIES } = require('../models');
const { httpError } = require('../utils/http');
const { round2, parseAmount, parseDay, parseRange, todayIST } = require('../utils/money');
const { audit, voidStamp, parseMode } = require('./ledger.service');

/** Day-to-day running costs: fuel, labour, loading, transport and the rest. */

async function listExpenses({ category, mode, from, to, includeVoided } = {}) {
  const filter = {};
  if (category) filter.category = category;
  if (mode) filter.mode = mode;
  if (includeVoided !== 'true') filter['voided.at'] = { $exists: false };
  const range = parseRange({ from, to });
  if (range) filter.date = range;

  const items = await Expense.find(filter).sort({ date: -1, createdAt: -1 }).limit(2000).lean();
  const live = items.filter((e) => !e.voided);
  const byCategory = EXPENSE_CATEGORIES.map((c) => ({
    category: c,
    total: round2(live.filter((e) => e.category === c).reduce((s, e) => s + e.amount, 0))
  })).filter((c) => c.total > 0);
  return { items, total: round2(live.reduce((s, e) => s + e.amount, 0)), byCategory, categories: EXPENSE_CATEGORIES };
}

async function createExpense(user, body) {
  if (!EXPENSE_CATEGORIES.includes(body.category)) throw httpError(400, 'Choose an expense category');
  const expense = await Expense.create({
    date: body.date ? parseDay(body.date, 'Expense date') : todayIST(),
    category: body.category,
    amount: parseAmount(body.amount),
    mode: parseMode(body.mode),
    paidTo: String(body.paidTo || '').trim(),
    notes: String(body.notes || '').trim(),
    recordedBy: user._id,
    recordedByName: user.name
  });
  await audit(user, 'expense.add', 'Expense', expense._id, { category: expense.category, amount: expense.amount });
  return expense;
}

async function voidExpense(user, id, { reason }) {
  const stamp = voidStamp(user, reason);
  const expense = await Expense.findOneAndUpdate(
    { _id: id, 'voided.at': { $exists: false } },
    { $set: { voided: stamp } },
    { new: true }
  );
  if (!expense) throw httpError(400, 'This expense is already voided');
  await audit(user, 'expense.void', 'Expense', expense._id, { amount: expense.amount, reason: stamp.reason });
  return expense;
}

module.exports = { listExpenses, createExpense, voidExpense };
