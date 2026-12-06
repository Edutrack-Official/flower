/**
 * The whole trading day, end to end: products, a customer and a vendor, a
 * purchase, orders, part and full payments, an expense, and the dashboard and
 * reports that should come out of them.
 */
const bcrypt = require('bcryptjs');
const { call, check, start, stop } = require('./harness');

const day = (offset = 0) => new Date(Date.now() + 5.5 * 3600000 + offset * 86400000).toISOString().slice(0, 10);

(async () => {
  await start();
  const { User } = require('../src/models');

  await User.create({ name: 'Owner', mobile: '9876543210', email: 'admin@test.in', passwordHash: await bcrypt.hash('admin1234', 10) });

  /* ---------------------------------------------------------------- auth */
  const bad = await call('authLogin', { body: { email: 'admin@test.in', password: 'nope' } });
  check('wrong password refused', bad.status === 401, bad.body);
  const login = await call('authLogin', { body: { email: 'ADMIN@test.in', password: 'admin1234' } });
  check('admin signs in', login.status === 200 && login.body.user.role === 'admin', login.body);
  const A = login.body.accessToken;
  const anon = await call('dashboard', {});
  check('signed-out request refused', anon.status === 401, anon.body);

  const forgot = await call('authForgotPassword', { body: { email: 'admin@test.in' } });
  check('reset code issued', forgot.status === 200 && /^\d{6}$/.test(forgot.body.devOtp), forgot.body);
  const reset = await call('authResetPassword', { body: { email: 'admin@test.in', otp: forgot.body.devOtp, password: 'newpass123' } });
  check('password reset with code', reset.status === 200, reset.body);
  const relog = await call('authLogin', { body: { email: 'admin@test.in', password: 'newpass123' } });
  check('signs in with new password', relog.status === 200, relog.body);

  /* ------------------------------------------------------------ products */
  const rose = await call('productCreate', {
    token: A,
    body: { name: 'Red Rose', category: 'Roses', unit: 'bundle', purchasePrice: 80, sellingPrice: 100 }
  });
  check('product created', rose.status === 200 && rose.body.nameKey === 'red rose', rose.body);
  const jasmine = await call('productCreate', {
    token: A,
    body: { name: 'Jasmine', category: 'Loose flowers', unit: 'kg', purchasePrice: 300, sellingPrice: 400 }
  });
  const dupe = await call('productCreate', {
    token: A,
    body: { name: 'red  rose', category: 'Roses', unit: 'bundle', purchasePrice: 1, sellingPrice: 2 }
  });
  check('duplicate product name refused', dupe.status === 409, dupe.body);
  const badUnit = await call('productCreate', { token: A, body: { name: 'X', category: 'Y', unit: 'litre', purchasePrice: 1, sellingPrice: 2 } });
  check('unknown unit refused', badUnit.status === 400, badUnit.body);

  /* ------------------------------------------------- customers & vendors */
  const badPhone = await call('customerCreate', { token: A, body: { name: 'Bad', phone: '123' } });
  check('invalid phone refused', badPhone.status === 400, badPhone.body);
  const cust = await call('customerCreate', {
    token: A,
    body: { name: 'Murugan Traders', phone: '9123456789', address: 'Madurai', lorryNumber: 'tn 58 ab 1234', openingBalance: 500 }
  });
  check('customer created, lorry number upper-cased', cust.status === 200 && cust.body.lorryNumber === 'TN 58 AB 1234', cust.body);
  const C = cust.body._id;

  const vend = await call('vendorCreate', {
    token: A,
    body: { name: 'Hosur Farms', phone: '9000000001', productIds: [rose.body._id, jasmine.body._id] }
  });
  check('vendor created with products supplied', vend.status === 200 && vend.body.productIds.length === 2, vend.body);
  const V = vend.body._id;

  /* ------------------------------------------------------------ purchase */
  const pu = await call('purchaseCreate', {
    token: A,
    body: {
      vendorId: V,
      date: day(0),
      items: [
        { productId: rose.body._id, quantity: 50 },
        { productId: jasmine.body._id, quantity: 2.5, rate: 320 }
      ]
    }
  });
  check('purchase: 50 × ₹80 + 2.5 × ₹320 = ₹4,800', pu.status === 200 && pu.body.total === 4800 && pu.body.purchaseNo === 'PU-0001', pu.body);

  const futurePu = await call('purchaseCreate', { token: A, body: { vendorId: V, date: day(2), items: [{ productId: rose.body._id, quantity: 1 }] } });
  check('future-dated purchase refused', futurePu.status === 400, futurePu.body);

  /* --------------------------------------------------------------- orders */
  const noItems = await call('orderCreate', { token: A, body: { customerId: C, items: [] } });
  check('order needs a product', noItems.status === 400, noItems.body);

  const o1 = await call('orderCreate', {
    token: A,
    body: {
      customerId: C,
      date: day(-1),
      items: [
        { productId: rose.body._id, quantity: 30 },
        { productId: jasmine.body._id, quantity: 1.5, rate: 420 }
      ]
    }
  });
  check(
    'order: 30 × ₹100 + 1.5 × ₹420 = ₹3,630, lorry from customer',
    o1.status === 200 && o1.body.total === 3630 && o1.body.status === 'pending' && o1.body.lorryNumber === 'TN 58 AB 1234',
    o1.body
  );
  const o2 = await call('orderCreate', { token: A, body: { customerId: C, date: day(0), status: 'delivered', items: [{ productId: rose.body._id, quantity: 10 }] } });
  check('order created as delivered', o2.status === 200 && o2.body.status === 'delivered' && o2.body.total === 1000, o2.body);

  const edit = await call('orderUpdate', {
    token: A,
    params: { id: o1.body._id },
    body: { customerId: C, date: day(-1), items: [{ productId: rose.body._id, quantity: 20 }, { productId: jasmine.body._id, quantity: 1.5, rate: 420 }] }
  });
  check('pending order edited: ₹2,630', edit.status === 200 && edit.body.total === 2630, edit.body);
  const editDelivered = await call('orderUpdate', { token: A, params: { id: o2.body._id }, body: { customerId: C, items: [{ productId: rose.body._id, quantity: 1 }] } });
  check('delivered order cannot be edited', editDelivered.status === 400, editDelivered.body);

  const deliver = await call('orderDeliver', { token: A, params: { id: o1.body._id } });
  check('order marked delivered', deliver.status === 200 && deliver.body.status === 'delivered', deliver.body);

  // Customer owes 500 (opening) + 2,630 + 1,000 = 4,130.
  let c = await call('customerGet', { token: A, params: { id: C } });
  check('customer outstanding ₹4,130', c.body.account.outstanding === 4130, c.body.account);

  /* ------------------------------------------------------------- payments */
  const over = await call('paymentCreate', { token: A, params: { party: 'customer' }, body: { partyId: C, amount: 5000, mode: 'Cash' } });
  check('overpayment refused', over.status === 400, over.body);
  const badMode = await call('paymentCreate', { token: A, params: { party: 'customer' }, body: { partyId: C, amount: 100, mode: 'Card' } });
  check('unknown payment mode refused', badMode.status === 400, badMode.body);

  const p1 = await call('paymentCreate', { token: A, params: { party: 'customer' }, body: { partyId: C, amount: 1500, mode: 'UPI', reference: 'UTR123' } });
  check('partial customer payment, receipt RC-0001', p1.status === 200 && p1.body.paymentNo === 'RC-0001', p1.body);

  c = await call('customerGet', { token: A, params: { id: C } });
  const [newer, older] = c.body.orders;
  check('outstanding ₹2,630 after payment', c.body.account.outstanding === 2630, c.body.account);
  check('₹1,500 clears the ₹500 opening, then ₹1,000 of the oldest order', older.paid === 1000 && older.payStatus === 'partial', older);
  check('newest order still unpaid', newer.payStatus === 'unpaid', newer);

  const receipt = await call('paymentGet', { token: A, params: { id: p1.body._id } });
  check('receipt carries party and balance', receipt.status === 200 && receipt.body.party.name === 'Murugan Traders' && receipt.body.account.outstanding === 2630, receipt.body);

  const vp = await call('paymentCreate', { token: A, params: { party: 'vendor' }, body: { partyId: V, amount: 4800, mode: 'Bank' } });
  check('full vendor payment, VP-0001', vp.status === 200 && vp.body.paymentNo === 'VP-0001', vp.body);
  const vNothing = await call('paymentCreate', { token: A, params: { party: 'vendor' }, body: { partyId: V, amount: 1, mode: 'Cash' } });
  check('nothing left to pay the vendor', vNothing.status === 400, vNothing.body);

  const purchases = await call('purchases', { token: A });
  check('purchase shows as paid', purchases.body.items[0].payStatus === 'paid', purchases.body.items[0]);

  /* -------------------------------------------------- cancel and void */
  const noReason = await call('orderCancel', { token: A, params: { id: o2.body._id }, body: {} });
  check('cancel needs a reason', noReason.status === 400, noReason.body);
  const cancel = await call('orderCancel', { token: A, params: { id: o2.body._id }, body: { reason: 'Returned' } });
  check('order cancelled', cancel.status === 200 && cancel.body.status === 'cancelled', cancel.body);
  c = await call('customerGet', { token: A, params: { id: C } });
  check('cancelled order stops counting: ₹1,630', c.body.account.outstanding === 1630, c.body.account);

  const voidP = await call('paymentVoid', { token: A, params: { id: p1.body._id }, body: { reason: 'Entered twice' } });
  check('payment voided', voidP.status === 200 && voidP.body.voided.reason === 'Entered twice', voidP.body);
  c = await call('customerGet', { token: A, params: { id: C } });
  check('voided payment stops counting: ₹3,130', c.body.account.outstanding === 3130, c.body.account);
  const p2 = await call('paymentCreate', { token: A, params: { party: 'customer' }, body: { partyId: C, amount: 1500, mode: 'Cash' } });
  check('re-entered payment', p2.status === 200 && p2.body.paymentNo === 'RC-0002', p2.body);

  /* ------------------------------------------------------------- expenses */
  const ex = await call('expenseCreate', { token: A, body: { category: 'Fuel', amount: 250, mode: 'Cash', date: day(0) } });
  check('expense recorded', ex.status === 200 && ex.body.amount === 250, ex.body);
  await call('expenseCreate', { token: A, body: { category: 'Labour', amount: 300, mode: 'UPI', date: day(0) } });
  const badCat = await call('expenseCreate', { token: A, body: { category: 'Party', amount: 1, mode: 'Cash' } });
  check('unknown expense category refused', badCat.status === 400, badCat.body);
  const exList = await call('expenses', { token: A });
  check('expense total ₹550', exList.body.total === 550 && exList.body.byCategory.length === 2, exList.body);

  /* ---------------------------------------------------- dashboard/reports */
  // Sales 2,630 (one live order); purchases 4,800; expenses 550 → net −2,720.
  const dash = await call('dashboard', { token: A, query: { period: 'all' } });
  check(
    'dashboard totals',
    dash.status === 200 &&
      dash.body.sales.total === 2630 &&
      dash.body.purchases.total === 4800 &&
      dash.body.expenses.total === 550 &&
      dash.body.profit.net === -2720 &&
      dash.body.customerOutstanding.total === 1630 &&
      dash.body.vendorOutstanding.total === 0,
    dash.body
  );

  const sales = await call('reportSales', { token: A, query: { from: day(-7), to: day(0) } });
  const roseLine = sales.body.byProduct.find((p) => p.name === 'Red Rose');
  check('sales report: 20 bundles of rose sold for ₹2,000', sales.body.total === 2630 && roseLine.quantity === 20 && roseLine.amount === 2000, sales.body);

  const pr = await call('reportPurchases', { token: A, query: { vendorId: V } });
  check('purchase report by vendor', pr.body.total === 4800 && pr.body.byParty[0].name === 'Hosur Farms', pr.body);

  const outstanding = await call('reportOutstanding', { token: A });
  check('outstanding report', outstanding.body.customers.totalDue === 1630 && outstanding.body.vendors.rows.length === 0, outstanding.body);

  const profit = await call('reportProfit', { token: A, query: { from: day(-7), to: day(0) } });
  check('profit report by day', profit.body.granularity === 'day' && profit.body.totals.net === -2720 && profit.body.rows.length === 2, profit.body);

  /* ------------------------------------------- purchase from orders */
  // Live orders now: o1 (20 rose + 1.5 jasmine, delivered). Add a pending one.
  const o3 = await call('orderCreate', { token: A, body: { customerId: C, items: [{ productId: rose.body._id, quantity: 15 }, { productId: jasmine.body._id, quantity: 2 }] } });
  const demand = await call('orderDemand', { token: A, query: { ids: `${o1.body._id},${o3.body._id}` } });
  const dRose = demand.body.lines && demand.body.lines.find((l) => l.name === 'Red Rose');
  const dJas = demand.body.lines && demand.body.lines.find((l) => l.name === 'Jasmine');
  check(
    'demand: 20 + 15 = 35 rose, 1.5 + 2 = 3.5 kg jasmine, at purchase price',
    demand.status === 200 && dRose.quantity === 35 && dJas.quantity === 3.5 && dRose.purchasePrice === 80 && dRose.orderNos.length === 2,
    demand.body
  );
  check('vendor supplying both is suggested first', demand.body.suggestedVendors[0].name === 'Hosur Farms' && demand.body.suggestedVendors[0].coverCount === 2, demand.body.suggestedVendors);
  const demandCancelled = await call('orderDemand', { token: A, query: { ids: o2.body._id } });
  check('cancelled order cannot be bought for', demandCancelled.status === 400, demandCancelled.body);
  const demandNone = await call('orderDemand', { token: A, query: { ids: '' } });
  check('demand needs an order', demandNone.status === 400, demandNone.body);

  const fromOrders = await call('purchaseCreate', {
    token: A,
    body: {
      vendorId: V,
      sourceOrderIds: [o3.body._id, o1.body._id],
      items: demand.body.lines.map((l) => ({ productId: l.productId, quantity: l.quantity, rate: l.purchasePrice }))
    }
  });
  check(
    'purchase raised from orders: 35 × ₹80 + 3.5 × ₹300 = ₹3,850, sources oldest first',
    fromOrders.status === 200 && fromOrders.body.total === 3850 && fromOrders.body.sourceOrderNos.join() === `${o1.body.orderNo},${o3.body.orderNo}`,
    fromOrders.body
  );
  const badSource = await call('purchaseCreate', { token: A, body: { vendorId: V, sourceOrderIds: [o2.body._id], items: [{ productId: rose.body._id, quantity: 1 }] } });
  check('cancelled order refused as a source', badSource.status === 400, badSource.body);
  const o1Again = await call('orderGet', { token: A, params: { id: o1.body._id } });
  check('order shows the purchase raised for it', o1Again.body.order.purchases.length === 1 && o1Again.body.order.purchases[0].purchaseNo === fromOrders.body.purchaseNo, o1Again.body.order.purchases);
  const listed = await call('orders', { token: A, query: { status: 'pending' } });
  check('order list carries purchases', listed.body.items.find((o) => o._id === o3.body._id).purchases.length === 1, listed.body.items);
  const byOrderNo = await call('purchases', { token: A, query: { q: o3.body.orderNo } });
  check('purchase found by source order no.', byOrderNo.body.items.length === 1, byOrderNo.body.items);
  await call('purchaseVoid', { token: A, params: { id: fromOrders.body._id }, body: { reason: 'test' } });
  const o1Voided = await call('orderGet', { token: A, params: { id: o1.body._id } });
  check('voided purchase no longer marks the order', o1Voided.body.order.purchases.length === 0, o1Voided.body.order.purchases);
  await call('orderCancel', { token: A, params: { id: o3.body._id }, body: { reason: 'test cleanup' } });

  /* ------------------------------------------------------------- deletes */
  const delUsed = await call('productDelete', { token: A, params: { id: rose.body._id } });
  check('product on a bill cannot be deleted', delUsed.status === 409, delUsed.body);
  const delCust = await call('customerDelete', { token: A, params: { id: C } });
  check('customer with orders cannot be deleted', delCust.status === 409, delCust.body);
  const spare = await call('customerCreate', { token: A, body: { name: 'Walk-in', phone: '9111111111' } });
  const delSpare = await call('customerDelete', { token: A, params: { id: spare.body._id } });
  check('unused customer deleted', delSpare.status === 200, delSpare.body);
  const lily = await call('productCreate', { token: A, body: { name: 'Lily', category: 'Lilies', unit: 'piece', purchasePrice: 10, sellingPrice: 15 } });
  await call('vendorUpdate', { token: A, params: { id: V }, body: { name: 'Hosur Farms', phone: '9000000001', productIds: [lily.body._id] } });
  const delLily = await call('productDelete', { token: A, params: { id: lily.body._id } });
  const vAfter = await call('vendorGet', { token: A, params: { id: V } });
  check('unused product deleted and removed from vendor', delLily.status === 200 && vAfter.body.vendor.productIds.length === 0, vAfter.body);

  await stop();
})().catch(async (err) => {
  console.error(err);
  process.exit(1);
});
