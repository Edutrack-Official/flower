/** Every amount on screen is INR, grouped the Indian way: ₹1,20,000. */
const WHOLE = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const PAISE = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Whole rupees stay whole (₹10,000); anything with paise always shows two places (₹1,96,608.70). */
export const inr = (n: number | null | undefined) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return (Number.isInteger(v) ? WHOLE : PAISE).format(v);
};

/** Quantities keep up to three decimals and drop trailing zeros: 2.5, 10, 1.375. */
export const qty = (n: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(n);

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const DATE = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const DATE_TIME = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

/** A calendar day stored as UTC midnight — formatted in UTC so it never slips a day. */
export const fmtDate = (iso?: string | null) => (iso ? DATE.format(new Date(iso)) : "—");
/** A real moment (createdAt etc.), shown in IST. */
export const fmtDateTime = (iso?: string | null) => (iso ? DATE_TIME.format(new Date(iso)) : "—");
/** `2026-03` or `2026-03-14` from the reports. */
export const fmtPeriod = (p: string) => (p.length === 7 ? MONTH.format(new Date(`${p}-01T00:00:00Z`)) : fmtDate(`${p}T00:00:00Z`));

/** Today in India as `YYYY-MM-DD`, for date inputs. */
export function todayISO(): string {
  return new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
}

export function shiftISO(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}

export function monthStartISO(): string {
  return `${todayISO().slice(0, 7)}-01`;
}
