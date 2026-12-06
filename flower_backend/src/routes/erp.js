const { route } = require('../utils/http');
const { requireAdmin } = require('../middleware/auth');
const products = require('../services/products.service');
const parties = require('../services/parties.service');
const orders = require('../services/orders.service');
const purchases = require('../services/purchases.service');
const payments = require('../services/payments.service');
const expenses = require('../services/expenses.service');
const reports = require('../services/reports.service');

/** The ERP. Every write records who made it and lands in the audit log. */

const items = (fn) => async (ctx) => ({ items: await fn(ctx) });

// Dashboard
route('dashboard', ['GET'], 'dashboard', requireAdmin, ({ query }) => reports.dashboard(query));

// Products
route('products', ['GET'], 'products', requireAdmin, ({ query }) => products.listProducts(query));
route('productCreate', ['POST'], 'products', requireAdmin, ({ user, body }) => products.createProduct(user, body));
route('productUpdate', ['PUT'], 'products/{id}', requireAdmin, ({ user, params, body }) => products.updateProduct(user, params.id, body));
route('productDelete', ['DELETE'], 'products/{id}', requireAdmin, ({ user, params }) => products.deleteProduct(user, params.id));

// Customers and vendors
for (const kind of ['customer', 'vendor']) {
  const base = `${kind}s`;
  route(`${kind}List`, ['GET'], base, requireAdmin, items(({ query }) => parties.listParties(kind, query)));
  route(`${kind}Create`, ['POST'], base, requireAdmin, ({ user, body }) => parties.createParty(kind, user, body));
  route(`${kind}Get`, ['GET'], `${base}/{id}`, requireAdmin, ({ params }) => parties.getParty(kind, params.id));
  route(`${kind}Update`, ['PUT'], `${base}/{id}`, requireAdmin, ({ user, params, body }) => parties.updateParty(kind, user, params.id, body));
  route(`${kind}Delete`, ['DELETE'], `${base}/{id}`, requireAdmin, ({ user, params }) => parties.deleteParty(kind, user, params.id));
}

// Sales orders
route('orders', ['GET'], 'orders', requireAdmin, items(({ query }) => orders.listOrders(query)));
route('orderDemand', ['GET'], 'orders/demand', requireAdmin, ({ query }) => orders.orderDemand(query));
route('orderCreate', ['POST'], 'orders', requireAdmin, ({ user, body }) => orders.createOrder(user, body));
route('orderGet', ['GET'], 'orders/{id}', requireAdmin, ({ params }) => orders.getOrder(params.id));
route('orderUpdate', ['PUT'], 'orders/{id}', requireAdmin, ({ user, params, body }) => orders.updateOrder(user, params.id, body));
route('orderDeliver', ['POST'], 'orders/{id}/deliver', requireAdmin, ({ user, params }) => orders.deliverOrder(user, params.id));
route('orderCancel', ['POST'], 'orders/{id}/cancel', requireAdmin, ({ user, params, body }) => orders.cancelOrder(user, params.id, body));

// Purchases
route('purchases', ['GET'], 'purchases', requireAdmin, items(({ query }) => purchases.listPurchases(query)));
route('purchaseCreate', ['POST'], 'purchases', requireAdmin, ({ user, body }) => purchases.createPurchase(user, body));
route('purchaseGet', ['GET'], 'purchases/{id}', requireAdmin, ({ params }) => purchases.getPurchase(params.id));
route('purchaseVoid', ['POST'], 'purchases/{id}/void', requireAdmin, ({ user, params, body }) => purchases.voidPurchase(user, params.id, body));

// Payments: /payments/customer and /payments/vendor
route('payments', ['GET'], 'payments/{party}', requireAdmin, items(({ params, query }) => payments.listPayments(params.party, query)));
route('paymentCreate', ['POST'], 'payments/{party}', requireAdmin, ({ user, params, body }) => payments.createPayment(params.party, user, body));
route('paymentGet', ['GET'], 'payment/{id}', requireAdmin, ({ params }) => payments.getPayment(params.id));
route('paymentVoid', ['POST'], 'payment/{id}/void', requireAdmin, ({ user, params, body }) => payments.voidPayment(user, params.id, body));

// Expenses
route('expenses', ['GET'], 'expenses', requireAdmin, ({ query }) => expenses.listExpenses(query));
route('expenseCreate', ['POST'], 'expenses', requireAdmin, ({ user, body }) => expenses.createExpense(user, body));
route('expenseVoid', ['POST'], 'expenses/{id}/void', requireAdmin, ({ user, params, body }) => expenses.voidExpense(user, params.id, body));

// Reports
route('reportSales', ['GET'], 'reports/sales', requireAdmin, ({ query }) => reports.billReport('sales', query));
route('reportPurchases', ['GET'], 'reports/purchases', requireAdmin, ({ query }) => reports.billReport('purchases', query));
route('reportOutstanding', ['GET'], 'reports/outstanding', requireAdmin, () => reports.outstandingReport());
route('reportProfit', ['GET'], 'reports/profit', requireAdmin, ({ query }) => reports.profitReport(query));
