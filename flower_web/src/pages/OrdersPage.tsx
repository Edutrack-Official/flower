import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api, apiError } from "@/api/client";
import type { Customer, Order, OrderStatus } from "@/api/types";
import { Button, ErrorNote, Icon, Notice, PageHeader, Pill, Select, Spinner } from "@/components/ui";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { DateRange, presetRange, type Range } from "@/components/ui/DateRange";
import { Modal, ReasonDialog } from "@/components/ui/Modal";
import { OrderStatusPill, PayStatusPill } from "@/components/ui/StatusPill";
import { FilterTabs, SearchInput } from "@/components/ui/Toolbar";
import { LinesTable, PrintSheet, SheetFacts } from "@/components/BillView";
import { clsx } from "@/lib/clsx";
import { downloadCsv } from "@/lib/csv";
import { fmtDate, fmtDateTime, inr } from "@/lib/format";
import { useApi } from "@/lib/useApi";

type Tab = "" | OrderStatus;

/** Every customer order, filterable by status, customer and date. */
export function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<Tab>("");
  const [range, setRange] = useState<Range>(presetRange("all"));
  const [q, setQ] = useState("");
  const [customerId, setCustomerId] = useState("");
  const customers = useApi<{ items: Customer[] }>("/customers", { withBalance: "false" });
  const { data, error, loading, reload } = useApi<{ items: Order[] }>("/orders", { status, q, customerId, ...range });
  const open = params.get("open");
  const navigate = useNavigate();

  /**
   * Orders ticked for "Create purchase". Cancelled orders cannot be ticked.
   * The selection survives filtering, so orders can be gathered across views.
   */
  const [selected, setSelected] = useState<Map<string, Order>>(new Map());
  const toggle = (o: Order) =>
    setSelected((m) => {
      const next = new Map(m);
      if (next.has(o._id)) next.delete(o._id);
      else next.set(o._id, o);
      return next;
    });
  const selectable = (data?.items ?? []).filter((o) => o.status !== "cancelled");
  const allInViewSelected = selectable.length > 0 && selectable.every((o) => selected.has(o._id));
  const toggleAllInView = () =>
    setSelected((m) => {
      const next = new Map(m);
      if (allInViewSelected) selectable.forEach((o) => next.delete(o._id));
      else selectable.forEach((o) => next.set(o._id, o));
      return next;
    });
  const createPurchase = () => navigate(`/purchases/new?fromOrders=${[...selected.keys()].join(",")}`);

  const live = (data?.items ?? []).filter((o) => o.status !== "cancelled");
  const total = live.reduce((s, o) => s + o.total, 0);

  const checkbox = (o: Order) =>
    o.status === "cancelled" ? (
      <span className="block w-5" />
    ) : (
      <input
        type="checkbox"
        aria-label={`Select ${o.orderNo}`}
        checked={selected.has(o._id)}
        onChange={() => toggle(o)}
        onClick={(e) => e.stopPropagation()}
        className="w-5 h-5 accent-primary cursor-pointer align-middle"
      />
    );

  const columns: Column<Order>[] = [
    { key: "select", header: "", cell: checkbox, className: "w-10 !pr-0" },
    { key: "no", header: "Order", cell: (o) => <span className="font-code font-medium">{o.orderNo}</span> },
    { key: "date", header: "Date", cell: (o) => fmtDate(o.date) },
    {
      key: "customer",
      header: "Customer",
      cell: (o) => (
        <div>
          <p className="font-medium">{o.customerName}</p>
          {o.lorryNumber && <p className="text-helper-text text-on-surface-variant font-code">{o.lorryNumber}</p>}
        </div>
      ),
    },
    { key: "items", header: "Items", cell: (o) => <span className="text-helper-text line-clamp-1">{o.items.map((i) => i.name).join(", ")}</span> },
    { key: "total", header: "Total", align: "right", cell: (o) => <b className={clsx(o.status === "cancelled" && "line-through")}>{inr(o.total)}</b> },
    {
      key: "status",
      header: "Status",
      cell: (o) => (
        <div className="flex flex-col items-start gap-1">
          <OrderStatusPill status={o.status} />
          <PurchasedTag order={o} />
        </div>
      ),
    },
    { key: "pay", header: "Payment", cell: (o) => (o.status !== "cancelled" ? <PayStatusPill status={o.payStatus} /> : null) },
  ];

  const exportCsv = () =>
    downloadCsv(
      `orders-${range.from || "all"}-${range.to || "all"}`,
      ["Order", "Date", "Customer", "Lorry", "Items", "Total", "Status", "Payment"],
      (data?.items ?? []).map((o) => [
        o.orderNo,
        o.date.slice(0, 10),
        o.customerName,
        o.lorryNumber,
        o.items.map((i) => `${i.name} ${i.quantity} ${i.unit} @ ${i.rate}`).join("; "),
        o.total,
        o.status,
        o.status === "cancelled" ? "" : o.payStatus ?? "",
      ]),
    );

  return (
    <div>
      <PageHeader
        title="Order History"
        count={data?.items.length}
        subtitle={data ? `${live.length} live orders worth ${inr(total)} in this view` : undefined}
        actions={
          <>
            <Button variant="secondary" icon="download" onClick={exportCsv} disabled={!data?.items.length}>
              Export
            </Button>
            <Link to="/sales/new">
              <Button icon="add">Create order</Button>
            </Link>
          </>
        }
      />
      <div className="mb-3 flex flex-col xl:flex-row xl:items-center gap-2">
        <DateRange value={range} onChange={setRange} />
        <div className="flex flex-col sm:flex-row gap-2 xl:ml-auto">
          <div className="sm:w-56">
            <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)} aria-label="Customer">
              <option value="">All customers</option>
              {customers.data?.items.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <SearchInput value={q} onChange={setQ} placeholder="Order no., customer, lorry" />
        </div>
      </div>
      {selected.size > 0 && (
        <div className="sticky top-[72px] z-sticky mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary-fixed px-4 py-2.5 shadow-card">
          <Icon name="check_box" size={20} className="text-primary" />
          <p className="text-body-medium text-on-primary-fixed">
            <b>{selected.size}</b> {selected.size === 1 ? "order" : "orders"} selected ·{" "}
            {inr([...selected.values()].reduce((s, o) => s + o.total, 0))}
          </p>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Map())}>
              Clear
            </Button>
            <Button size="sm" icon="shopping_cart" onClick={createPurchase}>
              Create purchase
            </Button>
          </div>
        </div>
      )}
      <div className="mb-4 flex items-end gap-3">
        <div className="flex-1 min-w-0">
        <FilterTabs
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: "All" },
            { value: "pending", label: "Pending" },
            { value: "delivered", label: "Delivered" },
            { value: "cancelled", label: "Cancelled" },
          ]}
        />
        </div>
        {selectable.length > 0 && (
          <button onClick={toggleAllInView} className="shrink-0 pb-2.5 text-helper-text font-semibold text-primary hover:underline">
            {allInViewSelected ? "Unselect all" : "Select all"} in view
          </button>
        )}
      </div>
      <DataTable
        rows={data?.items}
        loading={loading}
        error={error}
        columns={columns}
        rowKey={(o) => o._id}
        onRowClick={(o) => setParams({ open: o._id })}
        rowClassName={(o) => (o.status === "cancelled" ? "opacity-60" : selected.has(o._id) && "bg-primary-fixed/40")}
        empty={{ icon: "point_of_sale", title: "No orders in this view", action: <Link to="/sales/new"><Button icon="add">Create order</Button></Link> }}
        mobile={(o) => (
          <div className="flex gap-3">
            <div className="pt-0.5">{checkbox(o)}</div>
            <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold truncate">{o.customerName}</p>
                <p className="text-helper-text text-on-surface-variant">
                  <span className="font-code">{o.orderNo}</span> · {fmtDate(o.date)}
                </p>
              </div>
              <p className={clsx("font-bold tabular", o.status === "cancelled" && "line-through")}>{inr(o.total)}</p>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <OrderStatusPill status={o.status} />
              {o.status !== "cancelled" && <PayStatusPill status={o.payStatus} />}
              <PurchasedTag order={o} />
            </div>
            </div>
          </div>
        )}
      />
      <OrderModal
        id={open}
        onClose={() => setParams({})}
        onChanged={reload}
      />
    </div>
  );
}

export function OrderModal({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const { data, error, loading, reload } = useApi<{ order: Order; customer: Customer | null }>(id ? `/orders/${id}` : null);
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const order = data?.order;

  const deliver = async () => {
    setBusy(true);
    try {
      await api.post(`/orders/${id}/deliver`);
      toast.success("Marked delivered");
      reload();
      onChanged();
    } catch (err) {
      toast.error(apiError(err, "Could not update"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!id}
      onClose={onClose}
      title={order ? `Order ${order.orderNo}` : "Order"}
      subtitle={order && `${order.customerName} · ${fmtDate(order.date)}`}
      icon="point_of_sale"
      width="sm:max-w-2xl"
      footer={
        order && (
          <>
            {order.status !== "cancelled" && (
              <Button variant="ghost" className="mr-auto !text-error" icon="block" onClick={() => setCancelling(true)}>
                Cancel order
              </Button>
            )}
            <Button variant="secondary" icon="print" onClick={() => window.print()}>
              Print
            </Button>
            {order.status === "pending" && (
              <>
                <Link to={`/sales/${order._id}/edit`}>
                  <Button variant="secondary" icon="edit">
                    Edit
                  </Button>
                </Link>
                <Button variant="success" icon="local_shipping" loading={busy} onClick={deliver}>
                  Mark delivered
                </Button>
              </>
            )}
            {order.status !== "cancelled" && (
              <Link to={`/purchases/new?fromOrders=${order._id}`}>
                <Button variant="secondary" icon="shopping_cart">
                  Create purchase
                </Button>
              </Link>
            )}
            {order.status !== "cancelled" && (order.balance ?? 0) > 0 && (
              <Link to={`/payments/customers?new=${order.customerId}`}>
                <Button icon="payments">Receive payment</Button>
              </Link>
            )}
          </>
        )
      }
    >
      {error && <ErrorNote message={error} />}
      {!data && loading && <Spinner />}
      {order && (
        <div className="space-y-4">
          {order.cancelled && (
            <Notice tone="danger" icon="block">
              Cancelled by {order.cancelled.byName} on {fmtDateTime(order.cancelled.at)}: {order.cancelled.reason}
            </Notice>
          )}
          {!!order.purchases?.length && (
            <Notice tone="info" icon="shopping_cart">
              Purchased for this order in{" "}
              {order.purchases.map((p, i) => (
                <span key={p._id}>
                  {i > 0 && ", "}
                  <Link to={`/purchases?open=${p._id}`} className="font-code font-semibold text-primary hover:underline">
                    {p.purchaseNo}
                  </Link>
                </span>
              ))}
              .
            </Notice>
          )}
          <PrintSheet title="Sales bill" number={order.orderNo} date={order.date}>
            <SheetFacts
              rows={[
                ["Customer", order.customerName],
                ["Phone", data.customer?.phone],
                ["Lorry no.", order.lorryNumber],
                ["Status", <OrderStatusPill status={order.status} />],
              ]}
            />
            <LinesTable items={order.items} total={order.total} />
            {order.status !== "cancelled" && order.payStatus && (
              <div className="mt-3 flex items-center justify-end gap-3 text-body-main">
                <PayStatusPill status={order.payStatus} />
                <span>
                  Paid {inr(order.paid)} · Balance <b>{inr(order.balance)}</b>
                </span>
              </div>
            )}
            {order.notes && <p className="mt-3 text-helper-text text-on-surface-variant">Note: {order.notes}</p>}
          </PrintSheet>
          <p className="no-print text-helper-text text-on-surface-variant">
            Recorded by {order.recordedByName} on {fmtDateTime(order.createdAt)}
            {order.deliveredAt && ` · Delivered ${fmtDateTime(order.deliveredAt)} by ${order.deliveredByName}`}. Payments settle the customer's
            account oldest bill first; this bill's paid amount is its share.
          </p>
        </div>
      )}
      <ReasonDialog
        open={cancelling}
        title={`Cancel ${order?.orderNo ?? "order"}`}
        message="The order stays in the history, struck through, and stops counting towards sales and the customer's balance."
        confirmLabel="Cancel order"
        onClose={() => setCancelling(false)}
        onConfirm={async (reason) => {
          await api.post(`/orders/${id}/cancel`, { reason });
          toast.success("Order cancelled");
          reload();
          onChanged();
        }}
      />
    </Modal>
  );
}

/** "Purchased · PU-0003" when a live purchase was raised for the order. */
function PurchasedTag({ order }: { order: Order }) {
  if (!order.purchases?.length || order.status === "cancelled") return null;
  return (
    <Pill tone="purple" icon="shopping_cart" className="normal-case">
      {order.purchases.map((p) => p.purchaseNo).join(", ")}
    </Pill>
  );
}
