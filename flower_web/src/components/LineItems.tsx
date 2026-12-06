import type { Product } from "@/api/types";
import { Button, IconButton, Input } from "@/components/ui";
import { SearchSelect, type Option } from "@/components/ui/SearchSelect";
import { clsx } from "@/lib/clsx";
import { inr, round2 } from "@/lib/format";

/** One editable line. Kept as strings while typing; numbers only when sent. */
export interface DraftLine {
  key: number;
  productId: string;
  quantity: string;
  rate: string;
}

let nextKey = 1;
export const blankLine = (): DraftLine => ({ key: nextKey++, productId: "", quantity: "", rate: "" });

export const lineAmount = (l: DraftLine) => {
  const q = Number(l.quantity);
  const r = Number(l.rate);
  return Number.isFinite(q) && Number.isFinite(r) ? round2(q * r) : 0;
};

export const linesTotal = (lines: DraftLine[]) => round2(lines.reduce((s, l) => s + lineAmount(l), 0));

const QTY = /^\d+(\.\d{1,3})?$/;
const RATE = /^\d+(\.\d{1,2})?$/;

/** The first problem with the lines, or null. Blank trailing rows are ignored. */
export function linesError(lines: DraftLine[]): string | null {
  const used = lines.filter((l) => l.productId || l.quantity || l.rate);
  if (used.length === 0) return "Add at least one product";
  for (const [i, l] of used.entries()) {
    if (!l.productId) return `Line ${i + 1}: choose a product`;
    if (!QTY.test(l.quantity.trim()) || Number(l.quantity) <= 0) return `Line ${i + 1}: enter a quantity (up to 3 decimals)`;
    if (!RATE.test(l.rate.trim()) || Number(l.rate) <= 0) return `Line ${i + 1}: enter a rate (up to 2 decimals)`;
  }
  return null;
}

export const linesPayload = (lines: DraftLine[]) =>
  lines.filter((l) => l.productId).map((l) => ({ productId: l.productId, quantity: Number(l.quantity), rate: Number(l.rate) }));

/**
 * Products, quantities and rates. Picking a product fills in its default rate
 * (`priceField`), which can then be changed for this bill only.
 */
export function LineItems({
  lines,
  onChange,
  products,
  priceField,
  preferred = [],
  error,
}: {
  lines: DraftLine[];
  onChange: (lines: DraftLine[]) => void;
  products: Product[];
  priceField: "sellingPrice" | "purchasePrice";
  /** Product ids to list first, e.g. what the chosen vendor supplies. */
  preferred?: string[];
  error?: string | null;
}) {
  const byId = new Map(products.map((p) => [p._id, p]));
  const options: Option[] = [...products]
    .filter((p) => p.isActive || lines.some((l) => l.productId === p._id))
    .sort((a, b) => Number(preferred.includes(b._id)) - Number(preferred.includes(a._id)) || a.name.localeCompare(b.name))
    .map((p) => ({ value: p._id, label: p.name, hint: `${inr(p[priceField])}/${p.unit}${preferred.includes(p._id) ? " · supplies" : ""}` }));

  const update = (key: number, patch: Partial<DraftLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  return (
    <div>
      <div className="hidden md:grid grid-cols-[minmax(0,1fr)_120px_130px_130px_40px] gap-2 px-1 pb-1.5 text-label-caps uppercase text-on-surface-variant">
        <span>Product</span>
        <span>Quantity</span>
        <span>Rate (₹)</span>
        <span className="text-right">Amount</span>
        <span />
      </div>
      <div className="space-y-2">
        {lines.map((l, i) => {
          const product = byId.get(l.productId);
          return (
            <div
              key={l.key}
              className="grid grid-cols-2 md:grid-cols-[minmax(0,1fr)_120px_130px_130px_40px] gap-2 items-center rounded-lg md:rounded-none border md:border-0 border-outline-variant p-3 md:p-0"
            >
              <div className="col-span-2 md:col-span-1">
                <SearchSelect
                  value={l.productId}
                  options={options}
                  placeholder={`Product ${i + 1}`}
                  onChange={(productId) => {
                    const p = byId.get(productId);
                    update(l.key, { productId, rate: p ? String(p[priceField]) : l.rate });
                  }}
                />
              </div>
              <div className="relative">
                <Input
                  inputMode="decimal"
                  aria-label="Quantity"
                  placeholder="Qty"
                  value={l.quantity}
                  onChange={(e) => update(l.key, { quantity: e.target.value })}
                  className="pr-14"
                />
                {product && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-helper-text text-on-surface-variant">{product.unit}</span>}
              </div>
              <Input inputMode="decimal" aria-label="Rate" placeholder="Rate" prefix="₹" value={l.rate} onChange={(e) => update(l.key, { rate: e.target.value })} />
              <p className={clsx("text-right font-semibold tabular", !lineAmount(l) && "text-on-surface-variant")}>{inr(lineAmount(l))}</p>
              <div className="flex justify-end">
                <IconButton
                  icon="close"
                  label="Remove line"
                  tone="danger"
                  disabled={lines.length === 1}
                  onClick={() => onChange(lines.filter((x) => x.key !== l.key))}
                />
              </div>
            </div>
          );
        })}
      </div>
      {error && <p className="mt-2 text-helper-text text-error">{error}</p>}
      <div className="mt-3 flex items-center justify-between gap-3">
        <Button variant="secondary" size="sm" icon="add" onClick={() => onChange([...lines, blankLine()])}>
          Add line
        </Button>
        <p className="text-body-main">
          Total <span className="ml-2 text-xl font-extrabold tabular text-primary">{inr(linesTotal(lines))}</span>
        </p>
      </div>
    </div>
  );
}
