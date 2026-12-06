import { useState } from "react";
import { Link } from "react-router-dom";
import type { OutstandingReport, OutstandingRow } from "@/api/types";
import { Button, Card, ErrorNote, PageHeader, Spinner, Stat } from "@/components/ui";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FilterTabs } from "@/components/ui/Toolbar";
import { Balance } from "@/pages/PartiesPage";
import { downloadCsv } from "@/lib/csv";
import { inr, todayISO } from "@/lib/format";
import { useApi } from "@/lib/useApi";

/** Who owes you and whom you owe, as of today, largest first. */
export function OutstandingReportPage() {
  const { data, error, loading } = useApi<OutstandingReport>("/reports/outstanding");
  const [tab, setTab] = useState<"customers" | "vendors">("customers");
  const isCustomers = tab === "customers";
  const block = data?.[tab];

  const columns: Column<OutstandingRow>[] = [
    {
      key: "name",
      header: isCustomers ? "Customer" : "Vendor",
      cell: (r) => (
        <div>
          <p className="font-medium">{r.name}</p>
          <p className="text-helper-text text-on-surface-variant">
            {r.phone}
            {r.lorryNumber && ` · ${r.lorryNumber}`}
          </p>
        </div>
      ),
    },
    { key: "opening", header: "Opening", align: "right", cell: (r) => inr(r.openingBalance) },
    { key: "billed", header: "Billed", align: "right", cell: (r) => inr(r.totalBilled) },
    { key: "paid", header: "Paid", align: "right", cell: (r) => inr(r.totalPaid) },
    { key: "due", header: isCustomers ? "Outstanding" : "You owe", align: "right", cell: (r) => <Balance value={r.outstanding} strong /> },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (r) =>
        r.outstanding > 0 && (
          <Link to={`/payments/${tab}?new=${r._id}`} onClick={(e) => e.stopPropagation()}>
            <Button size="sm" variant="secondary" icon="payments">
              {isCustomers ? "Receive" : "Pay"}
            </Button>
          </Link>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Outstanding Report"
        subtitle="As of today. Opening balance + bills − payments."
        actions={
          <Button
            variant="secondary"
            icon="download"
            disabled={!block?.rows.length}
            onClick={() =>
              downloadCsv(
                `${tab}-outstanding-${todayISO()}`,
                ["Name", "Phone", "Opening", "Billed", "Paid", "Outstanding"],
                block!.rows.map((r) => [r.name, r.phone, r.openingBalance, r.totalBilled, r.totalPaid, r.outstanding]),
              )
            }
          >
            Export
          </Button>
        }
      />
      {error && <ErrorNote message={error} />}
      {!data && loading && <Spinner />}
      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 mb-5">
            <Card>
              <Stat label="Customers owe you" value={inr(data.customers.totalDue)} tone="warning" emphasis hint={data.customers.totalAdvance ? `Advances held: ${inr(data.customers.totalAdvance)}` : undefined} />
            </Card>
            <Card>
              <Stat label="You owe vendors" value={inr(data.vendors.totalDue)} tone="warning" emphasis hint={data.vendors.totalAdvance ? `Advances paid: ${inr(data.vendors.totalAdvance)}` : undefined} />
            </Card>
          </div>
          <div className="mb-4">
            <FilterTabs
              value={tab}
              onChange={setTab}
              options={[
                { value: "customers", label: `Customers (${data.customers.rows.length})` },
                { value: "vendors", label: `Vendors (${data.vendors.rows.length})` },
              ]}
            />
          </div>
          <DataTable
            rows={block!.rows}
            columns={columns}
            rowKey={(r) => r._id}
            empty={{ icon: "task_alt", title: "All settled", description: `No ${tab} have a balance.` }}
          />
        </>
      )}
    </div>
  );
}
