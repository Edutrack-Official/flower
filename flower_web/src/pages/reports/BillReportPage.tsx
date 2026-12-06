import { useState, type ReactNode } from "react";
import type { BillReport, Customer, Vendor } from "@/api/types";
import { Button, Card, ErrorNote, PageHeader, SectionTitle, Select, Spinner, Stat } from "@/components/ui";
import { DateRange, presetRange, type Range } from "@/components/ui/DateRange";
import { downloadCsv } from "@/lib/csv";
import { fmtDate, inr, qty } from "@/lib/format";
import { useApi } from "@/lib/useApi";

export function SalesReportPage() {
  return <BillReportPage kind="sales" />;
}

export function PurchaseReportPage() {
  return <BillReportPage kind="purchases" />;
}

/** Sales or purchases for a period: by customer/vendor, by product and by day. */
function BillReportPage({ kind }: { kind: "sales" | "purchases" }) {
  const sales = kind === "sales";
  const [range, setRange] = useState<Range>(presetRange("month"));
  const [partyId, setPartyId] = useState("");
  const parties = useApi<{ items: (Customer | Vendor)[] }>(sales ? "/customers" : "/vendors", { withBalance: "false" });
  const { data, error, loading } = useApi<BillReport>(`/reports/${kind}`, { ...range, [sales ? "customerId" : "vendorId"]: partyId });

  const who = sales ? "Customer" : "Vendor";
  const billWord = sales ? "Orders" : "Purchases";
  const days = data?.byDay.length ?? 0;

  const exportCsv = () => {
    if (!data) return;
    const tag = `${range.from || "all"}-${range.to || "all"}`;
    downloadCsv(
      `${kind}-report-${tag}`,
      ["Section", "Name / date", billWord, "Quantity", "Unit", "Amount"],
      [
        ...data.byParty.map((p) => [`By ${who.toLowerCase()}`, p.name, p.bills, "", "", p.total]),
        ...data.byProduct.map((p) => ["By product", p.name, "", p.quantity, p.unit, p.amount]),
        ...data.byDay.map((d) => ["By day", d.date, d.bills, "", "", d.total]),
        ["Total", "", data.count, "", "", data.total],
      ],
    );
  };

  return (
    <div>
      <PageHeader
        title={sales ? "Sales Report" : "Purchase Report"}
        subtitle={sales ? "Orders that are not cancelled, pending and delivered alike." : "Purchases that are not voided."}
        actions={
          <Button variant="secondary" icon="download" onClick={exportCsv} disabled={!data?.count}>
            Export
          </Button>
        }
      />
      <div className="mb-5 flex flex-col xl:flex-row xl:items-center gap-2">
        <DateRange value={range} onChange={setRange} />
        <div className="sm:w-64 xl:ml-auto">
          <Select value={partyId} onChange={(e) => setPartyId(e.target.value)} aria-label={who}>
            <option value="">All {who.toLowerCase()}s</option>
            {parties.data?.items.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {error && <ErrorNote message={error} />}
      {!data && loading && <Spinner />}
      {data && (
        <div className="space-y-5">
          <Card>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <Stat label={sales ? "Total sales" : "Total purchases"} value={inr(data.total)} tone="primary" emphasis />
              <Stat label={billWord} value={data.count} />
              <Stat label={`Average per ${sales ? "order" : "purchase"}`} value={inr(data.count ? data.total / data.count : 0)} />
              <Stat label="Average per day" value={inr(days ? data.total / days : 0)} hint={`${days} active days`} />
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <section>
              <SectionTitle>By {who.toLowerCase()}</SectionTitle>
              <ReportTable
                head={[who, billWord, "Amount", "Share"]}
                rows={data.byParty.map((p) => [p.name, p.bills, inr(p.total), share(p.total, data.total)])}
                empty={`No ${billWord.toLowerCase()} in this period.`}
              />
            </section>
            <section>
              <SectionTitle>By product</SectionTitle>
              <ReportTable
                head={["Product", "Quantity", "Amount", "Avg rate"]}
                rows={data.byProduct.map((p) => [p.name, `${qty(p.quantity)} ${p.unit}`, inr(p.amount), `${inr(p.quantity ? p.amount / p.quantity : 0)}/${p.unit}`])}
                empty="No products in this period."
              />
            </section>
          </div>

          <section>
            <SectionTitle>By day</SectionTitle>
            <ReportTable head={["Date", billWord, "Amount"]} rows={[...data.byDay].reverse().map((d) => [fmtDate(`${d.date}T00:00:00Z`), d.bills, inr(d.total)])} empty="Nothing in this period." />
          </section>
        </div>
      )}
    </div>
  );
}

const share = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : "—");

/** A plain report table: first column text, the rest right-aligned figures. */
export function ReportTable({ head, rows, empty, foot }: { head: string[]; rows: ReactNode[][]; empty: string; foot?: ReactNode[] }) {
  return (
    <Card padded={false} className="overflow-hidden">
      {rows.length === 0 ? (
        <p className="p-6 text-center text-body-main text-on-surface-variant">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-body-main">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant">
                {head.map((h, i) => (
                  <th key={h} className={`px-4 h-10 text-label-caps uppercase text-on-surface-variant whitespace-nowrap ${i ? "text-right" : "text-left"}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, n) => (
                <tr key={n} className="border-b border-outline-variant/60 last:border-0">
                  {r.map((c, i) => (
                    <td key={i} className={`px-4 py-2.5 ${i ? "text-right tabular whitespace-nowrap" : "font-medium"}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {foot && (
              <tfoot>
                <tr className="bg-surface-container-low border-t border-outline-variant font-bold">
                  {foot.map((c, i) => (
                    <td key={i} className={`px-4 py-2.5 ${i ? "text-right tabular whitespace-nowrap" : ""}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </Card>
  );
}
