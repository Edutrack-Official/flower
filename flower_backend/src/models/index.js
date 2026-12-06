const mongoose = require('mongoose');

const { Schema, model } = mongoose;
const { ObjectId } = Schema.Types;

/**
 * Every money record carries who recorded it and when (`recordedBy`,
 * `createdAt`). Nothing financial is ever deleted: a purchase, payment or
 * expense entered by mistake is *voided* with a reason, and an order is
 * *cancelled* with one. Both stay visible and stop counting, and the action
 * is written to the audit log as well.
 *
 * Customers, vendors and products are plain master data. They can be deleted
 * only while nothing refers to them.
 */

const otpSchema = new Schema(
  {
    otpHash: { type: String, default: null },
    expiresAt: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
    sentAt: { type: Date, default: null }
  },
  { _id: false }
);

const voidSchema = new Schema(
  {
    at: Date,
    by: { type: ObjectId, ref: 'User' },
    byName: String,
    reason: String
  },
  { _id: false }
);

/* ------------------------------------------------------------------ users */

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['admin'], default: 'admin' },
    isActive: { type: Boolean, default: true },
    passwordReset: { type: otpSchema, default: () => ({}) }
  },
  { timestamps: true }
);

/* --------------------------------------------------------------- products */

const UNITS = ['kg', 'piece', 'bundle', 'bunch', 'dozen', 'box', 'basket', 'packet'];

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    // Lower-cased name, so "Rose" and "rose " cannot both exist.
    nameKey: { type: String, required: true, unique: true },
    category: { type: String, required: true, trim: true },
    unit: { type: String, enum: UNITS, required: true },
    purchasePrice: { type: Number, required: true, min: 0 },
    sellingPrice: { type: Number, required: true, min: 0 },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

/* -------------------------------------------------- customers and vendors */

const customerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, trim: true, default: '' },
    lorryNumber: { type: String, trim: true, uppercase: true, default: '' },
    // What they already owed when they were entered. Positive = they owe us.
    openingBalance: { type: Number, default: 0 },
    notes: { type: String, trim: true, default: '' }
  },
  { timestamps: true }
);

const vendorSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, trim: true, default: '' },
    productIds: [{ type: ObjectId, ref: 'Product' }],
    // What we already owed them when they were entered. Positive = we owe them.
    openingBalance: { type: Number, default: 0 },
    notes: { type: String, trim: true, default: '' }
  },
  { timestamps: true }
);

/* ------------------------------------------------- orders and purchases */

/**
 * A line on an order or a purchase. Name and unit are copied from the product
 * so an old bill reads the same after the product is renamed.
 */
const lineSchema = new Schema(
  {
    productId: { type: ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    unit: { type: String, required: true },
    quantity: { type: Number, required: true },
    rate: { type: Number, required: true },
    amount: { type: Number, required: true }
  },
  { _id: false }
);

const orderSchema = new Schema(
  {
    orderNo: { type: String, required: true, unique: true },
    customerId: { type: ObjectId, ref: 'Customer', required: true, index: true },
    customerName: { type: String, required: true },
    date: { type: Date, required: true, index: true },
    lorryNumber: { type: String, trim: true, uppercase: true, default: '' },
    items: { type: [lineSchema], required: true },
    total: { type: Number, required: true },
    status: { type: String, enum: ['pending', 'delivered', 'cancelled'], default: 'pending', index: true },
    deliveredAt: Date,
    deliveredByName: String,
    cancelled: voidSchema,
    notes: { type: String, trim: true, default: '' },
    recordedBy: { type: ObjectId, ref: 'User' },
    recordedByName: String
  },
  { timestamps: true }
);

const purchaseSchema = new Schema(
  {
    purchaseNo: { type: String, required: true, unique: true },
    vendorId: { type: ObjectId, ref: 'Vendor', required: true, index: true },
    vendorName: { type: String, required: true },
    date: { type: Date, required: true, index: true },
    billNo: { type: String, trim: true, default: '' },
    // The customer orders this purchase was raised to fulfil, if any.
    sourceOrderIds: { type: [{ type: ObjectId, ref: 'Order' }], default: [], index: true },
    sourceOrderNos: { type: [String], default: [] },
    items: { type: [lineSchema], required: true },
    total: { type: Number, required: true },
    notes: { type: String, trim: true, default: '' },
    recordedBy: { type: ObjectId, ref: 'User' },
    recordedByName: String,
    voided: voidSchema
  },
  { timestamps: true }
);

/* --------------------------------------------------------------- payments */

const PAYMENT_MODES = ['Cash', 'UPI', 'Bank'];

/**
 * Money received from a customer or paid to a vendor. Payments settle the
 * party's account, not a single bill: they are matched to the oldest unpaid
 * bills first when a bill's paid status is shown.
 */
const paymentSchema = new Schema(
  {
    paymentNo: { type: String, required: true, unique: true },
    party: { type: String, enum: ['customer', 'vendor'], required: true },
    partyId: { type: ObjectId, required: true, index: true },
    partyName: { type: String, required: true },
    amount: { type: Number, required: true },
    date: { type: Date, required: true, index: true },
    mode: { type: String, enum: PAYMENT_MODES, required: true },
    reference: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    recordedBy: { type: ObjectId, ref: 'User' },
    recordedByName: String,
    voided: voidSchema
  },
  { timestamps: true }
);

/* --------------------------------------------------------------- expenses */

const EXPENSE_CATEGORIES = ['Fuel', 'Labour', 'Loading', 'Transport', 'Rent', 'Electricity', 'Packing', 'Maintenance', 'Other'];

const expenseSchema = new Schema(
  {
    date: { type: Date, required: true, index: true },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    amount: { type: Number, required: true },
    mode: { type: String, enum: PAYMENT_MODES, required: true },
    paidTo: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    recordedBy: { type: ObjectId, ref: 'User' },
    recordedByName: String,
    voided: voidSchema
  },
  { timestamps: true }
);

/* ------------------------------------------------------------------ audit */

const auditSchema = new Schema({
  at: { type: Date, default: Date.now, index: true },
  by: { type: ObjectId, ref: 'User' },
  byName: String,
  action: { type: String, required: true },
  entity: { type: String, required: true },
  entityId: { type: ObjectId },
  details: Schema.Types.Mixed
});

/** Sequential, human-readable ids (`SO-0001`, `PU-0001`, `RC-0001`). */
const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });

const Counter = model('Counter', counterSchema);

async function nextSeq(key) {
  const c = await Counter.findOneAndUpdate({ _id: key }, { $inc: { seq: 1 } }, { new: true, upsert: true });
  return c.seq;
}

const nextNo = async (key, prefix) => `${prefix}-${String(await nextSeq(key)).padStart(4, '0')}`;

module.exports = {
  User: model('User', userSchema),
  Product: model('Product', productSchema),
  Customer: model('Customer', customerSchema),
  Vendor: model('Vendor', vendorSchema),
  Order: model('Order', orderSchema),
  Purchase: model('Purchase', purchaseSchema),
  Payment: model('Payment', paymentSchema),
  Expense: model('Expense', expenseSchema),
  AuditLog: model('AuditLog', auditSchema),
  Counter,
  nextSeq,
  nextNo,
  UNITS,
  PAYMENT_MODES,
  EXPENSE_CATEGORIES
};
