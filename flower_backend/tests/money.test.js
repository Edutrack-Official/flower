/** Pure arithmetic: rounding, parsing and the oldest-first payment allocation. */
const { round2, parseAmount, parseQuantity, parseRange } = require('../src/utils/money');
const { allocate } = require('../src/services/ledger.service');

let passes = 0;
let failures = 0;
const check = (label, ok, detail) => {
  if (ok) {
    passes++;
    console.log(`PASS  ${label}`);
  } else {
    failures++;
    console.log(`FAIL  ${label}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`);
  }
};
const throws = (fn) => {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
};

check('round2(0.1 + 0.2) = 0.3', round2(0.1 + 0.2) === 0.3);
check('2.375 kg × ₹120.40 = ₹285.95', round2(2.375 * 120.4) === 285.95, round2(2.375 * 120.4));
check('parseAmount refuses zero', throws(() => parseAmount(0)));
check('parseAmount refuses three decimals', throws(() => parseAmount(10.005)));
check('parseQuantity takes three decimals', parseQuantity('2.375') === 2.375);
check('parseQuantity refuses four decimals', throws(() => parseQuantity(1.2345)));
check('parseRange: to is inclusive', parseRange({ to: '2026-03-01' }).$lt.toISOString() === '2026-03-02T00:00:00.000Z');
check('parseRange: from after to refused', throws(() => parseRange({ from: '2026-03-05', to: '2026-03-01' })));

const d = (s) => new Date(`${s}T00:00:00Z`);
const bills = [
  { _id: 'b2', date: d('2026-01-02'), createdAt: d('2026-01-02'), total: 3000 },
  { _id: 'b1', date: d('2026-01-01'), createdAt: d('2026-01-01'), total: 2000 },
  { _id: 'b3', date: d('2026-01-03'), createdAt: d('2026-01-03'), total: 1000 }
];
const a = Object.fromEntries(allocate(bills, 500, 3000).map((b) => [b._id, b]));
check('opening ₹500 is settled first', a.b1.paid === 2000 && a.b1.payStatus === 'paid', a.b1);
check('then the next oldest bill, partly', a.b2.paid === 500 && a.b2.balance === 2500 && a.b2.payStatus === 'partial', a.b2);
check('newest bill unpaid', a.b3.paid === 0 && a.b3.payStatus === 'unpaid', a.b3);
const adv = Object.fromEntries(allocate(bills, -1000, 0).map((b) => [b._id, b]));
check('an advance (negative opening) pays the oldest bill', adv.b1.paid === 1000 && adv.b1.payStatus === 'partial', adv.b1);

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
