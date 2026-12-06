import type { ReactNode } from "react";
import { clsx } from "@/lib/clsx";
import { Card, EmptyState, ErrorNote, Spinner } from "./index";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  align?: "left" | "right";
  className?: string;
}

/**
 * A table from `md` up and a stack of cards below it.
 *
 * Wide money tables do not shrink to a phone; scrolling them sideways hides the
 * very column you need. Each row instead becomes a card — `mobile(row)` when a
 * screen wants its own layout, otherwise label/value pairs from the columns.
 */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  mobile,
  loading,
  error,
  empty,
  rowClassName,
}: {
  rows: T[] | null | undefined;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  mobile?: (row: T) => ReactNode;
  loading?: boolean;
  error?: string | null;
  empty: { icon: string; title: string; description?: string; action?: ReactNode };
  rowClassName?: (row: T) => string | false | undefined;
}) {
  if (error) return <ErrorNote message={error} />;
  if (!rows) return loading ? <Spinner /> : null;
  if (rows.length === 0)
    return (
      <Card padded={false}>
        <EmptyState {...empty} />
      </Card>
    );

  return (
    <>
      <Card padded={false} className="hidden md:block overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-body-main">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant">
                {columns.map((c) => (
                  <th
                    key={c.key}
                    className={clsx(
                      "px-4 h-11 text-label-caps uppercase text-on-surface-variant whitespace-nowrap font-semibold",
                      c.align === "right" ? "text-right" : "text-left",
                    )}
                  >
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={clsx(
                    "border-b border-outline-variant/60 last:border-0",
                    onRowClick && "cursor-pointer hover:bg-surface-container-low",
                    rowClassName?.(row),
                  )}
                >
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      className={clsx("px-4 py-3 align-middle", c.align === "right" && "text-right tabular", c.className)}
                    >
                      {c.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="md:hidden space-y-2.5">
        {rows.map((row) => (
          <div
            key={rowKey(row)}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className={clsx(
              "bg-surface-container-lowest border border-outline-variant rounded-xl shadow-card p-4",
              onRowClick && "active:bg-surface-container-low cursor-pointer",
              rowClassName?.(row),
            )}
          >
            {mobile ? (
              mobile(row)
            ) : (
              <dl className="space-y-1.5">
                {columns.map((c) => (
                  <div key={c.key} className="flex justify-between gap-3">
                    <dt className="text-helper-text text-on-surface-variant">{c.header}</dt>
                    <dd className="text-body-main text-right">{c.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
