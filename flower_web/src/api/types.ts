/** Shapes returned by flower_backend. Dates arrive as ISO strings. */

export type Role = "admin";

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  mobile: string;
  role: Role;
}

export type PaymentMode = "Cash" | "UPI" | "Bank";
export const PAYMENT_MODES: PaymentMode[] = ["Cash", "UPI", "Bank"];

export type Unit = "kg" | "piece" | "bundle" | "bunch" | "dozen" | "box" | "basket" | "packet";
export const UNITS: Unit[] = ["kg", "piece", "bundle", "bunch", "dozen", "box", "basket", "packet"];

export const EXPENSE_CATEGORIES = [
  "Fuel",
  "Labour",
  "Loading",
  "Transport",
  "Rent",
  "Electricity",
  "Packing",
  "Maintenance",
  "Other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Voided {
  at: string;
  byName: string;
  reason: string;
}

export interface Product {
  _id: string;
  name: string;
  category: string;
  unit: Unit;
  purchasePrice: number;
  sellingPrice: number;
  isActive: boolean;
}

/** Running account of a customer or vendor. */
export interface Account {
  openingBalance: number;
  totalBilled: number;
  billCount: number;
  totalPaid: number;
  /** Positive: still owed. Negative: an advance. */
  outstanding: number;
}

export interface Customer extends Partial<Account> {
  _id: string;
  name: string;
  phone: string;
  address: string;
  lorryNumber: string;
  openingBalance: number;
  notes: string;
}

export interface Vendor extends Partial<Account> {
  _id: string;
  name: string;
  phone: string;
  address: string;
  /** Populated on list and detail. */
  productIds: Pick<Product, "_id" | "name" | "unit">[];
  openingBalance: number;
  notes: string;
}

export interface Line {
  productId: string;
  name: string;
  unit: Unit;
  quantity: number;
  rate: number;
  amount: number;
}

export type PayStatus = "paid" | "partial" | "unpaid";

/** Derived on read: payments are matched to the oldest bills first. */
export interface PayInfo {
  paid?: number;
  balance?: number;
  payStatus?: PayStatus;
}

export type OrderStatus = "pending" | "delivered" | "cancelled";

export interface Order extends PayInfo {
  _id: string;
  orderNo: string;
  customerId: string;
  customerName: string;
  date: string;
  lorryNumber: string;
  items: Line[];
  total: number;
  status: OrderStatus;
  deliveredAt?: string;
  deliveredByName?: string;
  cancelled?: Voided;
  notes: string;
  recordedByName: string;
  createdAt: string;
  /** Live purchases raised to fulfil this order. */
  purchases?: { _id: string; purchaseNo: string }[];
}

export interface Purchase extends PayInfo {
  _id: string;
  purchaseNo: string;
  vendorId: string;
  vendorName: string;
  date: string;
  billNo: string;
  /** The customer orders this purchase was raised for. */
  sourceOrderIds: string[];
  sourceOrderNos: string[];
  items: Line[];
  total: number;
  notes: string;
  recordedByName: string;
  voided?: Voided;
  createdAt: string;
}

export type Party = "customer" | "vendor";

export interface Payment {
  _id: string;
  paymentNo: string;
  party: Party;
  partyId: string;
  partyName: string;
  amount: number;
  date: string;
  mode: PaymentMode;
  reference: string;
  notes: string;
  recordedByName: string;
  voided?: Voided;
  createdAt: string;
}

export interface Expense {
  _id: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  mode: PaymentMode;
  paidTo: string;
  notes: string;
  recordedByName: string;
  voided?: Voided;
  createdAt: string;
}

export interface Sum {
  total: number;
  count: number;
}

export interface OutstandingRow extends Account {
  _id: string;
  name: string;
  phone: string;
  lorryNumber?: string;
}

export interface Dashboard {
  range: { from: string | null; to: string | null } | null;
  sales: Sum;
  purchases: Sum;
  expenses: Sum;
  received: Sum;
  paidOut: Sum;
  profit: { sales: number; purchases: number; expenses: number; gross: number; net: number };
  customerOutstanding: { total: number; advance: number; top: OutstandingRow[] };
  vendorOutstanding: { total: number; advance: number; top: OutstandingRow[] };
  pendingOrders: number;
  recentOrders: Order[];
}

export interface BillReport {
  total: number;
  count: number;
  byParty: { _id: string; name: string; bills: number; total: number }[];
  byProduct: { _id: string; name: string; unit: Unit; quantity: number; amount: number }[];
  byDay: { date: string; bills: number; total: number }[];
}

export interface OutstandingReport {
  customers: { rows: OutstandingRow[]; totalDue: number; totalAdvance: number };
  vendors: { rows: OutstandingRow[]; totalDue: number; totalAdvance: number };
}

export interface ProfitReport {
  granularity: "day" | "month";
  rows: { period: string; sales: number; purchases: number; expenses: number; gross: number; net: number }[];
  totals: { sales: number; purchases: number; expenses: number; gross: number; net: number };
  expensesByCategory: { category: ExpenseCategory; total: number }[];
}

/** What to buy to fill some orders, for the Add Purchase form. */
export interface OrderDemand {
  orders: Pick<Order, "_id" | "orderNo" | "customerName" | "date" | "status" | "total" | "purchases">[];
  lines: { productId: string; name: string; unit: Unit; quantity: number; purchasePrice: number; orderNos: string[] }[];
  suggestedVendors: { _id: string; name: string; phone: string; covers: string[]; coverCount: number }[];
}
