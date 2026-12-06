import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Dashboard, OutstandingRow } from "@/api/types";
import { Card, ErrorNote, Icon, PageHeader, SectionTitle, Spinner } from "@/components/ui";
import { OrderStatusPill, PayStatusPill } from "@/components/ui/StatusPill";
import { clsx } from "@/lib/clsx";
import { fmtDate, inr } from "@/lib/format";
import { useApi } from "@/lib/useApi";

type Period = "today" | "week" | "month" | "all";

const PERIODS: { value: Period; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "7 days" },
  { value: "month", label: "This month" },
  { value: "all", label: "All time" },
];

/**
 * In the order an owner asks: what did we sell and buy, what did it cost to
 * run, did we make money — and who owes whom right now. Outstanding figures
 * are always as of today; the rest follow the chosen period.
 */
export function DashboardPage() {
  const [period, setPeriod] = useState<Period>("month");
  const { data, error, loading } = useApi<Dashboard>("/dashboard", { period });

  return (
    <div>
      <PageHeader
        title="Overview"
        subtitle={
          data?.range
            ? `${fmtDate(data.range.from)}${data.range.from !== data.range.to ? ` – ${fmtDate(data.range.to)}` : ""}`
            : "All time"
        }
        actions={
          <div className="flex gap-1 p-1 rounded-lg bg-surface-container">
            {PERIODS.map((p) => (
              <button
                key={p.value}
                onClick={() => setPeriod(p.value)}
                className={clsx(
                  "h-8 px-3 rounded-md text-helper-text font-medium transition-colors",
                  period === p.value ? "bg-surface-container-lowest text-primary font-semibold shadow-card" : "text-on-surface-variant hover:text-on-surface",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        }
      />

      {error && <ErrorNote message={error} />}
      {!data && loading && <Spinner />}
      {data && (
        <>
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 mb-5">
            <Hero icon="point_of_sale" label="Total sales" value={inr(data.sales.total)} hint={`${data.sales.count} orders`} to="/reports/sales" accent />
            <Hero icon="shopping_cart" label="Total purchases" value={inr(data.purchases.total)} hint={`${data.purchases.count} purchases`} to="/reports/purchases" />
            <Hero icon="receipt_long" label="Total expenses" value={inr(data.expenses.total)} hint={`${data.expenses.count} entries`} to="/expenses" />
            <Hero
              icon={data.profit.net >= 0 ? "trending_up" : "trending_down"}
              label="Net profit"
              value={inr(data.profit.net)}
              hint="Sales − purchases − expenses"
              to="/reports/profit"
              tone={data.profit.net >= 0 ? "success" : "danger"}
            />
            <Hero
              icon="call_received"
              label="Customer outstanding"
              value={inr(data.customerOutstanding.total)}
              hint="To collect, as of today"
              to="/reports/outstanding"
              tone={data.customerOutstanding.total > 0 ? "warning" : undefined}
            />
            <Hero
              icon="call_made"
              label="Vendor outstanding"
              value={inr(data.vendorOutstanding.total)}
              hint="To pay, as of today"
              to="/reports/outstanding"
              tone={data.vendorOutstanding.total > 0 ? "warning" : undefined}
            />
          </div>

          {data.pendingOrders > 0 && (
            <Link
              to="/sales"
              className="mb-5 inline-flex items-center gap-2 h-9 pl-2.5 pr-3 rounded-lg border border-state-review/30 bg-state-review/10 text-body-medium hover:bg-state-review/15"
            >
              <Icon name="schedule" size={18} className="text-state-review" />
              <b>{data.pendingOrders}</b> {data.pendingOrders === 1 ? "order" : "orders"} waiting to be delivered
            </Link>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <h2 className="flex items-center gap-2 mb-4 text-section-header uppercase text-on-surface-variant">
                <Icon name="monitoring" size={18} className="text-primary" />
                Profit summary
              </h2>
              <dl className="space-y-2.5 text-body-main">
                <Row label="Sales" value={inr(data.profit.sales)} />
                <Row label="− Purchases" value={inr(data.profit.purchases)} />
                <Row label="Gross profit" value={inr(data.profit.gross)} strong />
                <Row label="− Expenses" value={inr(data.profit.expenses)} />
                <div className="border-t border-outline-variant pt-2.5">
                  <Row label="Net profit" value={inr(data.profit.net)} strong tone={data.profit.net >= 0 ? "success" : "danger"} />
                </div>
              </dl>
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-surface-container-low p-3">
                <div>
                  <p className="text-helper-text text-on-surface-variant">Received</p>
                  <p className="font-semibold tabular text-state-offline">{inr(data.received.total)}</p>
                </div>
                <div>
                  <p className="text-helper-text text-on-surface-variant">Paid to vendors</p>
                  <p className="font-semibold tabular">{inr(data.paidOut.total)}</p>
                </div>
              </div>
            </Card>

            <DueList title="Customers to collect from" icon="groups" rows={data.customerOutstanding.top} to="/payments/customers" empty="No customer dues." />
            <DueList title="Vendors to pay" icon="storefront" rows={data.vendorOutstanding.top} to="/payments/vendors" empty="Nothing owed to vendors." />
          </div>

          <section className="mt-5">
            <SectionTitle
              action={
                <Link to="/sales" className="text-helper-text font-semibold text-primary hover:underline">
                  All orders
                </Link>
              }
            >
              Recent orders
            </SectionTitle>
            <Card padded={false}>
              {data.recentOrders.length === 0 ? (
                <div className="p-6 text-center">
                  <p className="text-body-main text-on-surface-variant">No orders yet.</p>
                  <Link to="/sales/new" className="mt-2 inline-block text-body-medium font-semibold text-primary hover:underline">
                    Create the first order
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-outline-variant/60">
                  {data.recentOrders.map((o) => (
                    <li key={o._id}>
                      <Link to={`/sales?open=${o._id}`} className={clsx("flex items-center gap-3 px-4 sm:px-5 py-3 hover:bg-surface-container-low", o.status === "cancelled" && "opacity-60")}>
                        <span className="w-9 h-9 rounded-full bg-primary-fixed text-primary grid place-items-center text-body-medium font-semibold shrink-0">
                          {o.customerName.charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-body-medium truncate">{o.customerName}</p>
                          <p className="text-helper-text text-on-surface-variant">
                            <span className="font-code">{o.orderNo}</span> · {fmtDate(o.date)}
                          </p>
                        </div>
                        <div className="text-right space-y-1">
                          <p className="font-semibold tabular">{inr(o.total)}</p>
                          <div className="flex justify-end gap-1">
                            <OrderStatusPill status={o.status} />
                            {o.status !== "cancelled" && <span className="hidden sm:inline"><PayStatusPill status={o.payStatus} /></span>}
                          </div>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>
        </>
      )}
    </div>
  );
}

function Hero({
  icon,
  label,
  value,
  hint,
  to,
  accent,
  tone,
}: {
  icon: string;
  label: string;
  value: string;
  hint: string;
  to: string;
  accent?: boolean;
  tone?: "success" | "danger" | "warning";
}) {
  const toneText = { success: "text-state-offline", danger: "text-error", warning: "text-state-review" };
  return (
    <Link
      to={to}
      className={clsx(
        "rounded-xl border p-4 shadow-card min-w-0 transition-colors",
        accent
          ? "bg-gradient-to-br from-primary to-primary-container text-on-primary border-primary hover:brightness-105"
          : "bg-surface-container-lowest border-outline-variant hover:bg-surface-container-low",
      )}
    >
      <div className="flex items-center gap-2">
        <Icon name={icon} size={18} className={accent ? "opacity-90" : tone ? toneText[tone] : "text-primary"} />
        <p className={clsx("text-helper-text truncate", accent ? "opacity-90" : "text-on-surface-variant")}>{label}</p>
      </div>
      <p className={clsx("mt-2 text-lg sm:text-xl font-extrabold tabular break-words", !accent && tone && tone !== "warning" && toneText[tone])}>{value}</p>
      <p className={clsx("mt-1 text-helper-text", accent ? "opacity-85" : "text-on-surface-variant")}>{hint}</p>
    </Link>
  );
}

function Row({ label, value, strong, tone }: { label: string; value: ReactNode; strong?: boolean; tone?: "success" | "danger" }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className={clsx(strong ? "font-semibold text-on-surface" : "text-on-surface-variant")}>{label}</dt>
      <dd className={clsx("tabular", strong && "font-bold", tone === "success" && "text-state-offline", tone === "danger" && "text-error")}>{value}</dd>
    </div>
  );
}

function DueList({ title, icon, rows, to, empty }: { title: string; icon: string; rows: OutstandingRow[]; to: string; empty: string }) {
  return (
    <Card padded={false}>
      <div className="flex items-center justify-between px-4 sm:px-5 pt-4 pb-2">
        <h2 className="flex items-center gap-2 text-section-header uppercase text-on-surface-variant">
          <Icon name={icon} size={18} className="text-primary" />
          {title}
        </h2>
        <Link to={to} className="text-on-surface-variant hover:text-primary" aria-label={`Open ${title}`}>
          <Icon name="arrow_forward" size={18} />
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 pb-5 pt-2 text-body-main text-on-surface-variant">{empty}</p>
      ) : (
        <ul className="divide-y divide-outline-variant/60">
          {rows.map((r) => (
            <li key={r._id} className="flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5">
              <div className="min-w-0">
                <p className="text-body-medium truncate">{r.name}</p>
                <p className="text-helper-text text-on-surface-variant">{r.phone}</p>
              </div>
              <p className="font-semibold tabular text-state-review">{inr(r.outstanding)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
