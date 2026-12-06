import { useState } from "react";
import type { ProfitReport } from "@/api/types";
import { Button, Card, ErrorNote, Notice, PageHeader, SectionTitle, Spinner, Stat } from "@/components/ui";
import { DateRange, presetRange, type Range } from "@/components/ui/DateRange";
import { downloadCsv } from "@/lib/csv";
import { fmtPeriod, inr } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { ReportTable } from "./BillReportPage";

/**
 * Trading profit for a period. Flowers are perishable and no stock is carried,
 * so what was bought in the period is set against what was sold in it.
 */
export function ProfitReportPage() {
  const [range, setRange] = useState<Range>(presetRange("month"));
  const { data, error, loading } = useApi<ProfitReport>("/reports/profit", { ...range });

  const signed = (n: number) => <span className={n < 0 ? "text-error" : "text-state-offline"}>{inr(n)}</span>;

  return (
    <div>
      <PageHeader
        title="Profit Report"
        subtitle="Net profit = Sales − Purchases − Expenses."
        actions={
          <Button
            variant="secondary"
            icon="download"
            disabled={!data?.rows.length}
            onClick={() =>
              downloadCsv(
                `profit-${range.from || "all"}-${range.to || "all"}`,
                [data!.granularity === "day" ? "Date" : "Month", "Sales", "Purchases", "Gross profit", "Expenses", "Net profit"],
                [
                  ...data!.rows.map((r) => [r.period, r.sales, r.purchases, r.gross, r.expenses, r.net]),
                  ["Total", data!.totals.sales, data!.totals.purchases, data!.totals.gross, data!.totals.expenses, data!.totals.net],
                ],
              )
            }
          >
            Export
          </Button>
        }
      />
      <div className="mb-5">
        <DateRange value={range} onChange={setRange} />
      </div>

      {error && <ErrorNote message={error} />}
      {!data && loading && <Spinner />}
      {data && (
        <div className="space-y-5">
          <Card>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              <Stat label="Sales" value={inr(data.totals.sales)} tone="primary" />
              <Stat label="Purchases" value={inr(data.totals.purchases)} />
              <Stat label="Gross profit" value={inr(data.totals.gross)} tone={data.totals.gross >= 0 ? "success" : "danger"} hint="Sales − purchases" />
              <Stat label="Expenses" value={inr(data.totals.expenses)} />
              <Stat
                label="Net profit"
                value={inr(data.totals.net)}
                tone={data.totals.net >= 0 ? "success" : "danger"}
                emphasis
                hint={data.totals.sales ? `${((data.totals.net / data.totals.sales) * 100).toFixed(1)}% of sales` : undefined}
              />
            </div>
          </Card>

          {data.totals.sales === 0 && data.totals.purchases > 0 && (
            <Notice tone="warning">There are purchases but no sales in this period, so the profit is negative.</Notice>
          )}

          <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section>
              <SectionTitle>By {data.granularity}</SectionTitle>
              <ReportTable
                head={[data.granularity === "day" ? "Date" : "Month", "Sales", "Purchases", "Expenses", "Net"]}
                rows={[...data.rows].reverse().map((r) => [fmtPeriod(r.period), inr(r.sales), inr(r.purchases), inr(r.expenses), signed(r.net)])}
                foot={["Total", inr(data.totals.sales), inr(data.totals.purchases), inr(data.totals.expenses), signed(data.totals.net)]}
                empty="Nothing recorded in this period."
              />
            </section>
            <section>
              <SectionTitle>Expenses by category</SectionTitle>
              <ReportTable
                head={["Category", "Amount", "Share"]}
                rows={data.expensesByCategory.map((c) => [
                  c.category,
                  inr(c.total),
                  data.totals.expenses ? `${((c.total / data.totals.expenses) * 100).toFixed(1)}%` : "—",
                ])}
                empty="No expenses in this period."
              />
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
