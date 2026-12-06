import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api, apiError } from "@/api/client";
import type { OrderDemand, Product, Purchase, Vendor } from "@/api/types";
import { Button, Card, ErrorNote, Field, Icon, Input, Notice, PageHeader, Spinner, Textarea } from "@/components/ui";
import { SearchSelect } from "@/components/ui/SearchSelect";
import { LineItems, blankLine, linesError, linesPayload, type DraftLine } from "@/components/LineItems";
import { Balance } from "@/pages/PartiesPage";
import { fmtDate, inr, qty, todayISO } from "@/lib/format";
import { clsx } from "@/lib/clsx";
import { useApi } from "@/lib/useApi";

/**
 * Record stock bought from a vendor. What the vendor supplies is listed first.
 *
 * Opened as `?fromOrders=id,id` (from Order History), the lines start as the
 * total of each product across those orders and the vendor who supplies the
 * most of them is picked; the purchase then remembers which orders it is for.
 */
export function PurchaseFormPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const vendors = useApi<{ items: Vendor[] }>("/vendors");
  const products = useApi<{ items: Product[] }>("/products");
  const fromOrders = params.get("fromOrders") ?? "";
  const demand = useApi<OrderDemand>(fromOrders ? "/orders/demand" : null, { ids: fromOrders });

  const [vendorId, setVendorId] = useState(params.get("vendor") ?? "");
  const [date, setDate] = useState(todayISO());
  const [billNo, setBillNo] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([blankLine()]);
  const [errors, setErrors] = useState<{ vendor?: string; lines?: string | null }>({});
  const [busy, setBusy] = useState(false);

  const vendor = vendors.data?.items.find((v) => v._id === vendorId);

  // Prefill once from the orders: summed lines, and the best-covering vendor.
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (!demand.data || prefilled) return;
    setLines(demand.data.lines.map((l) => ({ ...blankLine(), productId: l.productId, quantity: String(l.quantity), rate: String(l.purchasePrice || "") })));
    const best = demand.data.suggestedVendors[0];
    if (!vendorId && best) setVendorId(best._id);
    setNotes(`For orders ${demand.data.orders.map((o) => o.orderNo).join(", ")}`);
    setPrefilled(true);
  }, [demand.data, prefilled, vendorId]);

  const supplied = new Set(vendor?.productIds.map((p) => p._id) ?? []);
  const notSupplied = vendor && supplied.size ? lines.filter((l) => l.productId && !supplied.has(l.productId)) : [];
  const alreadyBought = demand.data?.orders.filter((o) => o.purchases?.length) ?? [];

  const submit = async (e: FormEvent, again = false) => {
    e.preventDefault();
    const next = { vendor: vendorId ? undefined : "Choose a vendor", lines: linesError(lines) };
    setErrors(next);
    if (next.vendor || next.lines) return;
    setBusy(true);
    try {
      const sourceOrderIds = demand.data?.orders.map((o) => o._id) ?? [];
      const { data } = await api.post<Purchase>("/purchases", { vendorId, date, billNo, notes, items: linesPayload(lines), sourceOrderIds });
      toast.success(`${data.purchaseNo} recorded`);
      if (again && demand.data) {
        // The rest of the orders' products, from another vendor.
        const bought = new Set(linesPayload(lines).map((l) => l.productId));
        setVendorId("");
        setBillNo("");
        setLines(lines.filter((l) => !bought.has(l.productId)).length ? lines.filter((l) => !bought.has(l.productId)) : [blankLine()]);
      } else if (again) {
        setVendorId("");
        setBillNo("");
        setNotes("");
        setLines([blankLine()]);
      } else {
        navigate(`/purchases?open=${data._id}`);
      }
    } catch (err) {
      toast.error(apiError(err, "Could not save the purchase"));
    } finally {
      setBusy(false);
    }
  };

  if (vendors.error || products.error || demand.error) return <ErrorNote message={(vendors.error || products.error || demand.error)!} />;
  if (!vendors.data || !products.data || (fromOrders && !prefilled)) return <Spinner />;

  const missing = vendors.data.items.length === 0 || products.data.items.length === 0;

  return (
    <form onSubmit={submit} noValidate className="max-w-5xl">
      <PageHeader
        title={demand.data ? "Purchase for orders" : "Add Purchase"}
        subtitle={
          demand.data
            ? "Quantities are the total of each product across the orders. Change anything before saving."
            : "Rates start at each product's purchase price and can be changed for this bill."
        }
      />
      {demand.data && <FromOrders demand={demand.data} />}
      {missing ? (
        <Notice tone="info">
          Add at least one <Link className="font-semibold text-primary" to="/vendors">vendor</Link> and one{" "}
          <Link className="font-semibold text-primary" to="/products">product</Link> before recording a purchase.
        </Notice>
      ) : (
        <div className="space-y-4">
          <Card>
            <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <Field label="Vendor" required error={errors.vendor}>
                <SearchSelect
                  autoFocus={!vendorId}
                  value={vendorId}
                  invalid={!!errors.vendor}
                  placeholder="Search vendor"
                  options={vendors.data.items.map((v) => ({ value: v._id, label: v.name, hint: v.phone }))}
                  onChange={(v) => {
                    setVendorId(v);
                    setErrors((x) => ({ ...x, vendor: undefined }));
                  }}
                />
              </Field>
              <Field label="Purchase date" required>
                <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Vendor bill no.">
                <Input value={billNo} onChange={(e) => setBillNo(e.target.value)} placeholder="Optional" />
              </Field>
            </div>
            {demand.data && demand.data.suggestedVendors.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-helper-text text-on-surface-variant">Suppliers of these products:</span>
                {demand.data.suggestedVendors.map((v) => (
                  <button
                    key={v._id}
                    type="button"
                    onClick={() => setVendorId(v._id)}
                    className={clsx(
                      "h-7 px-2.5 rounded-full border text-helper-text transition-colors",
                      v._id === vendorId ? "border-primary bg-primary-fixed text-on-primary-fixed font-semibold" : "border-outline-variant hover:bg-surface-container",
                    )}
                  >
                    {v.name} · {v.coverCount}/{demand.data!.lines.length}
                  </button>
                ))}
              </div>
            )}
            {vendor && (
              <p className="mt-3 text-helper-text text-on-surface-variant">
                {vendor.productIds.length ? `Supplies ${vendor.productIds.map((p) => p.name).join(", ")} · ` : ""}
                You owe now: <Balance value={vendor.outstanding ?? 0} />
              </p>
            )}
          </Card>

          {alreadyBought.length > 0 && (
            <Notice tone="warning">
              Already purchased for {alreadyBought.map((o) => `${o.orderNo} (${o.purchases!.map((p) => p.purchaseNo).join(", ")})`).join("; ")}. Check you are not buying
              twice.
            </Notice>
          )}
          {notSupplied.length > 0 && (
            <Notice
              tone="info"
              action={
                <Button size="sm" variant="secondary" onClick={() => setLines(lines.filter((l) => !l.productId || supplied.has(l.productId)))}>
                  Keep only theirs
                </Button>
              }
            >
              {vendor!.name} is not listed as supplying {notSupplied.map((l) => products.data!.items.find((p) => p._id === l.productId)?.name).join(", ")}. Keep only
              their products here and use <b>Save &amp; new</b> to buy the rest from another vendor.
            </Notice>
          )}
          <Card>
            <LineItems
              lines={lines}
              onChange={(l) => {
                setLines(l);
                setErrors((x) => ({ ...x, lines: null }));
              }}
              products={products.data.items}
              priceField="purchasePrice"
              preferred={vendor?.productIds.map((p) => p._id)}
              error={errors.lines}
            />
          </Card>

          <Card>
            <Field label="Notes">
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
            </Field>
          </Card>

          <div className="flex flex-wrap justify-end gap-2 pb-6">
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button variant="secondary" icon="add" loading={busy} onClick={(e) => submit(e, true)}>
              Save &amp; new
            </Button>
            <Button type="submit" icon="check" loading={busy}>
              Save purchase
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}

/** The orders this purchase is for, with what they asked for in total. */
function FromOrders({ demand }: { demand: OrderDemand }) {
  return (
    <Card className="mb-4">
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 shrink-0 grid place-items-center rounded-lg bg-primary-fixed text-primary">
          <Icon name="point_of_sale" size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-body-medium font-semibold">
            From {demand.orders.length} {demand.orders.length === 1 ? "order" : "orders"} ·{" "}
            {inr(demand.orders.reduce((s, o) => s + o.total, 0))} of sales
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {demand.orders.map((o) => (
              <Link
                key={o._id}
                to={`/sales?open=${o._id}`}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-surface-container text-helper-text hover:bg-surface-container-high"
              >
                <span className="font-code font-semibold">{o.orderNo}</span>
                <span className="text-on-surface-variant">
                  {o.customerName} · {fmtDate(o.date)}
                </span>
              </Link>
            ))}
          </div>
          <p className="mt-2 text-helper-text text-on-surface-variant">
            Needed: {demand.lines.map((l) => `${l.name} ${qty(l.quantity)} ${l.unit}`).join(" · ")}
          </p>
        </div>
      </div>
    </Card>
  );
}
