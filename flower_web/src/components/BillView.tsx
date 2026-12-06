import type { ReactNode } from "react";
import type { Line } from "@/api/types";
import { APP_NAME } from "@/components/layout/Logo";
import { fmtDate, inr, qty } from "@/lib/format";

/**
 * A bill or receipt laid out for paper as well as the screen. Wrapped in
 * `.print-area`, so `window.print()` prints just this.
 */
export function PrintSheet({ title, number, date, children }: { title: string; number: string; date: string; children: ReactNode }) {
  return (
    <div className="print-area rounded-lg border border-outline-variant bg-surface-container-lowest p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4 border-b border-outline-variant pb-3 mb-3">
        <div>
          <p className="text-lg font-extrabold text-primary">{APP_NAME}</p>
          <p className="text-label-caps uppercase text-on-surface-variant">{title}</p>
        </div>
        <div className="text-right">
          <p className="font-code font-bold">{number}</p>
          <p className="text-helper-text text-on-surface-variant">{fmtDate(date)}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

export function LinesTable({ items, total }: { items: Line[]; total: number }) {
  return (
    <table className="w-full text-body-main">
      <thead>
        <tr className="border-b border-outline-variant text-label-caps uppercase text-on-surface-variant">
          <th className="py-2 text-left">Item</th>
          <th className="py-2 text-right">Qty</th>
          <th className="py-2 text-right">Rate</th>
          <th className="py-2 text-right">Amount</th>
        </tr>
      </thead>
      <tbody>
        {items.map((l, i) => (
          <tr key={i} className="border-b border-outline-variant/50">
            <td className="py-2">{l.name}</td>
            <td className="py-2 text-right tabular whitespace-nowrap">
              {qty(l.quantity)} {l.unit}
            </td>
            <td className="py-2 text-right tabular">{inr(l.rate)}</td>
            <td className="py-2 text-right tabular font-medium">{inr(l.amount)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={3} className="pt-3 text-right font-semibold">
            Total
          </td>
          <td className="pt-3 text-right text-lg font-extrabold tabular">{inr(total)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

/** Two-column label/value block for the party and bill details on a sheet. */
export function SheetFacts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 mb-4 text-body-main">
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-helper-text text-on-surface-variant">{k}</dt>
          <dd className="font-medium break-words">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
