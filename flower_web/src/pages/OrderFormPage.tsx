import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api, apiError } from "@/api/client";
import type { Customer, Order, Product } from "@/api/types";
import { Button, Card, ErrorNote, Field, Input, Notice, PageHeader, Segmented, Spinner, Textarea } from "@/components/ui";
import { SearchSelect } from "@/components/ui/SearchSelect";
import { LineItems, blankLine, linesError, linesPayload, type DraftLine } from "@/components/LineItems";
import { Balance } from "@/pages/PartiesPage";
import { todayISO } from "@/lib/format";
import { useApi } from "@/lib/useApi";

/**
 * Create a customer order, or edit one that is still pending. The lorry number
 * starts as the customer's own and can be changed for this trip.
 */
export function OrderFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const customers = useApi<{ items: Customer[] }>("/customers");
  const products = useApi<{ items: Product[] }>("/products");
  const existing = useApi<{ order: Order }>(id ? `/orders/${id}` : null);

  const [customerId, setCustomerId] = useState(params.get("customer") ?? "");
  const [date, setDate] = useState(todayISO());
  const [lorryNumber, setLorryNumber] = useState("");
  const [status, setStatus] = useState<"pending" | "delivered">("pending");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([blankLine()]);
  const [errors, setErrors] = useState<{ customer?: string; lines?: string | null }>({});
  const [busy, setBusy] = useState(false);

  // Editing: load the order once.
  const order = existing.data?.order;
  useEffect(() => {
    if (!order) return;
    setCustomerId(order.customerId);
    setDate(order.date.slice(0, 10));
    setLorryNumber(order.lorryNumber);
    setNotes(order.notes);
    setLines(order.items.map((i) => ({ ...blankLine(), productId: i.productId, quantity: String(i.quantity), rate: String(i.rate) })));
  }, [order]);

  const customer = customers.data?.items.find((c) => c._id === customerId);

  // A new order takes the customer's lorry number when the customer is picked.
  useEffect(() => {
    if (!id && customer) setLorryNumber(customer.lorryNumber);
  }, [id, customer?._id]);

  const submit = async (e: FormEvent, again = false) => {
    e.preventDefault();
    const next = { customer: customerId ? undefined : "Choose a customer", lines: linesError(lines) };
    setErrors(next);
    if (next.customer || next.lines) return;
    setBusy(true);
    try {
      const body = { customerId, date, lorryNumber, notes, items: linesPayload(lines), ...(id ? {} : { status }) };
      const { data } = id ? await api.put<Order>(`/orders/${id}`, body) : await api.post<Order>("/orders", body);
      toast.success(id ? `${data.orderNo} updated` : `${data.orderNo} created`);
      if (again) {
        setCustomerId("");
        setLines([blankLine()]);
        setNotes("");
        setLorryNumber("");
      } else {
        navigate(`/sales?open=${data._id}`);
      }
    } catch (err) {
      toast.error(apiError(err, "Could not save the order"));
    } finally {
      setBusy(false);
    }
  };

  if (customers.error || products.error || existing.error) return <ErrorNote message={(customers.error || products.error || existing.error)!} />;
  if (!customers.data || !products.data || (id && !order)) return <Spinner />;
  if (order && order.status !== "pending") {
    return (
      <Notice tone="warning" action={<Link to={`/sales?open=${order._id}`}><Button variant="secondary">Open order</Button></Link>}>
        {order.orderNo} is {order.status}. Only a pending order can be edited — cancel it and create a new one instead.
      </Notice>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="max-w-5xl">
      <PageHeader title={id ? `Edit ${order?.orderNo}` : "Create Order"} subtitle="Prices start at each product's selling price and can be changed for this order." />

      {customers.data.items.length === 0 || products.data.items.length === 0 ? (
        <Notice tone="info">
          You need at least one {customers.data.items.length === 0 ? <Link className="font-semibold text-primary" to="/customers">customer</Link> : null}
          {customers.data.items.length === 0 && products.data.items.length === 0 ? " and one " : ""}
          {products.data.items.length === 0 ? <Link className="font-semibold text-primary" to="/products">product</Link> : null} before creating an order.
        </Notice>
      ) : (
        <div className="space-y-4">
          <Card>
            <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <Field label="Customer" required error={errors.customer}>
                <SearchSelect
                  autoFocus={!id && !customerId}
                  value={customerId}
                  invalid={!!errors.customer}
                  placeholder="Search customer by name, phone or lorry"
                  options={customers.data.items.map((c) => ({ value: c._id, label: c.name, hint: c.lorryNumber || c.phone }))}
                  onChange={(v) => {
                    setCustomerId(v);
                    setErrors((x) => ({ ...x, customer: undefined }));
                  }}
                />
              </Field>
              <Field label="Order date" required>
                <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Lorry no.">
                <Input value={lorryNumber} onChange={(e) => setLorryNumber(e.target.value)} placeholder="TN 58 AB 1234" className="font-code uppercase" />
              </Field>
            </div>
            {customer && (
              <p className="mt-3 text-helper-text text-on-surface-variant">
                {customer.phone}
                {customer.address && ` · ${customer.address}`} · Outstanding now: <Balance value={customer.outstanding ?? 0} />
              </p>
            )}
          </Card>

          <Card>
            <LineItems lines={lines} onChange={(l) => { setLines(l); setErrors((x) => ({ ...x, lines: null })); }} products={products.data.items} priceField="sellingPrice" error={errors.lines} />
          </Card>

          <Card>
            <div className="grid gap-4 md:grid-cols-2">
              {!id && (
                <Field label="Status" hint="Choose Delivered when the flowers leave with the order.">
                  <Segmented
                    value={status}
                    onChange={setStatus}
                    options={[
                      { value: "pending", label: "Pending", icon: "schedule" },
                      { value: "delivered", label: "Delivered", icon: "local_shipping" },
                    ]}
                  />
                </Field>
              )}
              <Field label="Notes">
                <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
              </Field>
            </div>
          </Card>

          <div className="flex flex-wrap justify-end gap-2 pb-6">
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            {!id && (
              <Button variant="secondary" icon="add" loading={busy} onClick={(e) => submit(e, true)}>
                Save &amp; new
              </Button>
            )}
            <Button type="submit" icon="check" loading={busy}>
              {id ? "Save changes" : "Create order"}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
