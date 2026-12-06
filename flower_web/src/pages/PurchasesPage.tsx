import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api } from "@/api/client";
import type { PayStatus, Purchase, Vendor } from "@/api/types";
import { Button, ErrorNote, Notice, PageHeader, Select, Spinner, Toggle } from "@/components/ui";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { DateRange, presetRange, type Range } from "@/components/ui/DateRange";
import { Modal, ReasonDialog } from "@/components/ui/Modal";
import { PayStatusPill, VoidedPill } from "@/components/ui/StatusPill";
import { FilterTabs, SearchInput } from "@/components/ui/Toolbar";
import { LinesTable, PrintSheet, SheetFacts } from "@/components/BillView";
import { clsx } from "@/lib/clsx";
import { downloadCsv } from "@/lib/csv";
import { fmtDate, fmtDateTime, inr } from "@/lib/format";
import { useApi } from "@/lib/useApi";

/** Every purchase, with what is still pending to each vendor. */
export function PurchasesPage() {
  const [params, setParams] = useSearchParams();
  const [range, setRange] = useState<Range>(presetRange("all"));
  const [q, setQ] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [payStatus, setPayStatus] = useState<"" | PayStatus>("");
  const [showVoided, setShowVoided] = useState(false);
  const vendors = useApi<{ items: Vendor[] }>("/vendors", { withBalance: "false" });
  const { data, error, loading, reload } = useApi<{ items: Purchase[] }>("/purchases", {
    q,
    vendorId,
    payStatus,
    includeVoided: showVoided ? "true" : undefined,
    ...range,
  });
  const open = params.get("open");

  const live = (data?.items ?? []).filter((p) => !p.voided);
  const pending = live.reduce((s, p) => s + (p.balance ?? 0), 0);

  const columns: Column<Purchase>[] = [
    { key: "no", header: "Purchase", cell: (p) => <span className="font-code font-medium">{p.purchaseNo}</span> },
    { key: "date", header: "Date", cell: (p) => fmtDate(p.date) },
    {
      key: "vendor",
      header: "Vendor",
      cell: (p) => (
        <div>
          <p className="font-medium">{p.vendorName}</p>
          {(p.billNo || p.sourceOrderNos?.length > 0) && (
            <p className="text-helper-text text-on-surface-variant">
              {[p.billNo && `Bill ${p.billNo}`, p.sourceOrderNos?.length > 0 && `For ${p.sourceOrderNos.join(", ")}`].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      ),
    },
    { key: "items", header: "Items", cell: (p) => <span className="text-helper-text line-clamp-1">{p.items.map((i) => i.name).join(", ")}</span> },
    { key: "total", header: "Total", align: "right", cell: (p) => <b className={clsx(p.voided && "line-through")}>{inr(p.total)}</b> },
    { key: "pending", header: "Pending", align: "right", cell: (p) => (p.voided ? "—" : <span className={p.balance ? "text-state-review font-semibold" : ""}>{inr(p.balance)}</span>) },
    { key: "pay", header: "Status", cell: (p) => (p.voided ? <VoidedPill /> : <PayStatusPill status={p.payStatus} />) },
  ];

  const exportCsv = () =>
    downloadCsv(
      `purchases-${range.from || "all"}-${range.to || "all"}`,
      ["Purchase", "Date", "Vendor", "Bill no.", "Items", "Total", "Paid", "Pending", "Status"],
      live.map((p) => [
        p.purchaseNo,
        p.date.slice(0, 10),
        p.vendorName,
        p.billNo,
        p.items.map((i) => `${i.name} ${i.quantity} ${i.unit} @ ${i.rate}`).join("; "),
        p.total,
        p.paid,
        p.balance,
        p.payStatus,
      ]),
    );

  return (
    <div>
      <PageHeader
        title="Purchase History"
        count={data?.items.length}
        subtitle={data ? `${inr(live.reduce((s, p) => s + p.total, 0))} bought · ${inr(pending)} pending to vendors in this view` : undefined}
        actions={
          <>
            <Button variant="secondary" icon="download" onClick={exportCsv} disabled={!live.length}>
              Export
            </Button>
            <Link to="/purchases/new">
              <Button icon="add">Add purchase</Button>
            </Link>
          </>
        }
      />
      <div className="mb-3 flex flex-col xl:flex-row xl:items-center gap-2">
        <DateRange value={range} onChange={setRange} />
        <div className="flex flex-col sm:flex-row gap-2 xl:ml-auto">
          <div className="sm:w-56">
            <Select value={vendorId} onChange={(e) => setVendorId(e.target.value)} aria-label="Vendor">
              <option value="">All vendors</option>
              {vendors.data?.items.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.name}
                </option>
              ))}
            </Select>
          </div>
          <SearchInput value={q} onChange={setQ} placeholder="Purchase no., vendor, bill or order no." />
        </div>
      </div>
      <div className="mb-4 flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1">
          <FilterTabs
            value={payStatus}
            onChange={setPayStatus}
            options={[
              { value: "", label: "All" },
              { value: "unpaid", label: "Unpaid" },
              { value: "partial", label: "Partly paid" },
              { value: "paid", label: "Paid" },
            ]}
          />
        </div>
        <div className="sm:w-48 pb-2">
          <Toggle checked={showVoided} onChange={setShowVoided} label="Show voided" />
        </div>
      </div>
      <DataTable
        rows={data?.items}
        loading={loading}
        error={error}
        columns={columns}
        rowKey={(p) => p._id}
        onRowClick={(p) => setParams({ open: p._id })}
        rowClassName={(p) => !!p.voided && "opacity-60"}
        empty={{ icon: "shopping_cart", title: "No purchases in this view", action: <Link to="/purchases/new"><Button icon="add">Add purchase</Button></Link> }}
        mobile={(p) => (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold truncate">{p.vendorName}</p>
                <p className="text-helper-text text-on-surface-variant">
                  <span className="font-code">{p.purchaseNo}</span> · {fmtDate(p.date)}
                </p>
              </div>
              <p className={clsx("font-bold tabular", p.voided && "line-through")}>{inr(p.total)}</p>
            </div>
            <div className="mt-2">{p.voided ? <VoidedPill /> : <PayStatusPill status={p.payStatus} />}</div>
          </div>
        )}
      />
      <PurchaseModal id={open} onClose={() => setParams({})} onChanged={reload} />
    </div>
  );
}

function PurchaseModal({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const { data, error, loading, reload } = useApi<{ purchase: Purchase; vendor: Vendor | null }>(id ? `/purchases/${id}` : null);
  const [voiding, setVoiding] = useState(false);
  const p = data?.purchase;

  return (
    <Modal
      open={!!id}
      onClose={onClose}
      title={p ? `Purchase ${p.purchaseNo}` : "Purchase"}
      subtitle={p && `${p.vendorName} · ${fmtDate(p.date)}`}
      icon="shopping_cart"
      width="sm:max-w-2xl"
      footer={
        p && (
          <>
            {!p.voided && (
              <Button variant="ghost" className="mr-auto !text-error" icon="block" onClick={() => setVoiding(true)}>
                Void
              </Button>
            )}
            <Button variant="secondary" icon="print" onClick={() => window.print()}>
              Print
            </Button>
            {!p.voided && (p.balance ?? 0) > 0 && (
              <Link to={`/payments/vendors?new=${p.vendorId}`}>
                <Button icon="payments">Pay vendor</Button>
              </Link>
            )}
          </>
        )
      }
    >
      {error && <ErrorNote message={error} />}
      {!data && loading && <Spinner />}
      {p && (
        <div className="space-y-4">
          {p.voided && (
            <Notice tone="danger" icon="block">
              Voided by {p.voided.byName} on {fmtDateTime(p.voided.at)}: {p.voided.reason}
            </Notice>
          )}
          <PrintSheet title="Purchase" number={p.purchaseNo} date={p.date}>
            <SheetFacts
              rows={[
                ["Vendor", p.vendorName],
                ["Phone", data.vendor?.phone],
                ["Vendor bill no.", p.billNo],
                ["Recorded by", p.recordedByName],
              ]}
            />
            {p.sourceOrderIds?.length > 0 && (
              <p className="mb-4 text-body-main">
                <span className="text-helper-text text-on-surface-variant">For orders </span>
                {p.sourceOrderIds.map((oid, i) => (
                  <span key={oid}>
                    {i > 0 && ", "}
                    <Link to={`/sales?open=${oid}`} className="font-code font-semibold text-primary hover:underline">
                      {p.sourceOrderNos[i]}
                    </Link>
                  </span>
                ))}
              </p>
            )}
            <LinesTable items={p.items} total={p.total} />
            {!p.voided && p.payStatus && (
              <div className="mt-3 flex items-center justify-end gap-3 text-body-main">
                <PayStatusPill status={p.payStatus} />
                <span>
                  Paid {inr(p.paid)} · Pending <b>{inr(p.balance)}</b>
                </span>
              </div>
            )}
            {p.notes && <p className="mt-3 text-helper-text text-on-surface-variant">Note: {p.notes}</p>}
          </PrintSheet>
        </div>
      )}
      <ReasonDialog
        open={voiding}
        title={`Void ${p?.purchaseNo ?? "purchase"}`}
        message="The purchase stays in the history, struck through, and stops counting towards purchases and what you owe the vendor. Re-enter it if the details were wrong."
        confirmLabel="Void purchase"
        onClose={() => setVoiding(false)}
        onConfirm={async (reason) => {
          await api.post(`/purchases/${id}/void`, { reason });
          toast.success("Purchase voided");
          reload();
          onChanged();
        }}
      />
    </Modal>
  );
}
