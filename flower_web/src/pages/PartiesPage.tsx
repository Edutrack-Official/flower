import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { api, apiError } from "@/api/client";
import type { Account, Customer, Order, Party, Payment, Product, Purchase, Vendor } from "@/api/types";
import { Button, DetailList, ErrorNote, Field, Icon, IconButton, Input, PageHeader, Spinner, Stat, Textarea } from "@/components/ui";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { OrderStatusPill, PayStatusPill, VoidedPill } from "@/components/ui/StatusPill";
import { SearchInput } from "@/components/ui/Toolbar";
import { clsx } from "@/lib/clsx";
import { fmtDate, inr } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { isBlank, isMobile, useFormErrors } from "@/lib/validation";

type Row = (Customer | Vendor) & Partial<Account>;

const TEXT = {
  customer: {
    title: "Customers",
    one: "customer",
    icon: "groups",
    subtitle: "Who buys from you, and what each one still owes.",
    owesLabel: "Outstanding",
    billWord: "Orders",
    newBill: "New order",
    newBillTo: (id: string) => `/sales/new?customer=${id}`,
    payTo: (id: string) => `/payments/customers?new=${id}`,
    payLabel: "Receive payment",
  },
  vendor: {
    title: "Vendors",
    one: "vendor",
    icon: "storefront",
    subtitle: "Who supplies you, what they supply, and what you still owe them.",
    owesLabel: "You owe",
    billWord: "Purchases",
    newBill: "New purchase",
    newBillTo: (id: string) => `/purchases/new?vendor=${id}`,
    payTo: (id: string) => `/payments/vendors?new=${id}`,
    payLabel: "Pay vendor",
  },
} as const;

/** A balance as a trader reads it: owed in amber, settled in grey, advance in green. */
export function Balance({ value, strong }: { value: number; strong?: boolean }) {
  if (value === 0) return <span className="text-on-surface-variant">Settled</span>;
  if (value < 0) return <span className="text-state-offline font-medium">Advance {inr(-value)}</span>;
  return <span className={clsx("text-state-review tabular", strong ? "font-bold" : "font-semibold")}>{inr(value)}</span>;
}

export function CustomersPage() {
  return <PartiesPage kind="customer" />;
}

export function VendorsPage() {
  return <PartiesPage kind="vendor" />;
}

function PartiesPage({ kind }: { kind: Party }) {
  const t = TEXT[kind];
  const [q, setQ] = useState("");
  const { data, error, loading, reload } = useApi<{ items: Row[] }>(`/${kind}s`, { q });
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);

  const totalDue = (data?.items ?? []).reduce((s, r) => s + Math.max(0, r.outstanding ?? 0), 0);

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: kind === "customer" ? "Customer" : "Vendor",
      cell: (r) => (
        <div>
          <p className="font-medium">{r.name}</p>
          <p className="text-helper-text text-on-surface-variant">{r.phone}</p>
        </div>
      ),
    },
    kind === "customer"
      ? { key: "lorry", header: "Lorry no.", cell: (r) => <span className="font-code">{(r as Customer).lorryNumber || "—"}</span> }
      : {
          key: "products",
          header: "Supplies",
          cell: (r) => {
            const list = (r as Vendor).productIds;
            return list.length ? (
              <span className="text-helper-text">{list.map((p) => p.name).join(", ")}</span>
            ) : (
              <span className="text-on-surface-variant">—</span>
            );
          },
        },
    { key: "address", header: "Address", cell: (r) => <span className="text-helper-text line-clamp-1">{r.address || "—"}</span> },
    { key: "bills", header: t.billWord, align: "right", cell: (r) => r.billCount ?? 0 },
    { key: "billed", header: "Total billed", align: "right", cell: (r) => inr(r.totalBilled) },
    { key: "due", header: t.owesLabel, align: "right", cell: (r) => <Balance value={r.outstanding ?? 0} /> },
  ];

  return (
    <div>
      <PageHeader
        title={t.title}
        count={data?.items.length}
        subtitle={data ? `${t.subtitle} Total ${kind === "customer" ? "receivable" : "payable"}: ${inr(totalDue)}` : t.subtitle}
        actions={
          <Button icon="person_add" onClick={() => setEditing("new")}>
            Add {t.one}
          </Button>
        }
      />
      <div className="mb-4">
        <SearchInput value={q} onChange={setQ} placeholder={kind === "customer" ? "Name, phone or lorry no." : "Name or phone"} />
      </div>
      <DataTable
        rows={data?.items}
        loading={loading}
        error={error}
        columns={columns}
        rowKey={(r) => r._id}
        onRowClick={(r) => setOpen(r._id)}
        empty={{
          icon: t.icon,
          title: q ? `No ${t.one}s match` : `No ${t.one}s yet`,
          action: !q && (
            <Button icon="person_add" onClick={() => setEditing("new")}>
              Add {t.one}
            </Button>
          ),
        }}
        mobile={(r) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold">{r.name}</p>
              <p className="text-helper-text text-on-surface-variant">
                {r.phone}
                {kind === "customer" && (r as Customer).lorryNumber && ` · ${(r as Customer).lorryNumber}`}
              </p>
            </div>
            <div className="text-right">
              <p className="text-helper-text text-on-surface-variant">{t.owesLabel}</p>
              <Balance value={r.outstanding ?? 0} />
            </div>
          </div>
        )}
      />

      {editing && <PartyForm kind={kind} party={editing === "new" ? null : editing} onClose={() => setEditing(null)} onDone={reload} />}
      <PartyModal
        kind={kind}
        id={open}
        onClose={() => setOpen(null)}
        onEdit={(p) => {
          setOpen(null);
          setEditing(p);
        }}
        onDelete={(p) => {
          setOpen(null);
          setDeleting(p);
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${t.one}`}
        message={
          <>
            Delete <b>{deleting?.name}</b>? Only a {t.one} with no {t.billWord.toLowerCase()} or payments can be deleted.
          </>
        }
        confirmLabel="Delete"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          await api.delete(`/${kind}s/${deleting!._id}`);
          toast.success(`${kind === "customer" ? "Customer" : "Vendor"} deleted`);
          reload();
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------- form */

type Key = "name" | "phone" | "openingBalance";

function PartyForm({ kind, party, onClose, onDone }: { kind: Party; party: Row | null; onClose: () => void; onDone: () => void }) {
  const t = TEXT[kind];
  const [form, setForm] = useState({
    name: party?.name ?? "",
    phone: party?.phone ?? "",
    address: party?.address ?? "",
    lorryNumber: (party as Customer | null)?.lorryNumber ?? "",
    openingBalance: party ? String(party.openingBalance || "") : "",
    notes: party?.notes ?? "",
  });
  const [productIds, setProductIds] = useState<string[]>(((party as Vendor | null)?.productIds ?? []).map((p) => p._id));
  const products = useApi<{ items: Product[] }>(kind === "vendor" ? "/products" : null);
  const [busy, setBusy] = useState(false);
  const { errors, validate, clearError } = useFormErrors<Key>();

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (k === "name" || k === "phone" || k === "openingBalance") clearError(k);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const valid = validate([
      isBlank(form.name) && (["name", "Name is required"] as const),
      !isMobile(form.phone) && (["phone", "Enter a valid 10-digit phone number"] as const),
      !isBlank(form.openingBalance) &&
        !/^-?\d+(\.\d{1,2})?$/.test(form.openingBalance.trim()) &&
        (["openingBalance", "Enter an amount, e.g. 2500 (or -500 for an advance)"] as const),
    ]);
    if (!valid) return;
    setBusy(true);
    try {
      const body = { ...form, ...(kind === "vendor" ? { productIds } : {}) };
      if (party) await api.put(`/${kind}s/${party._id}`, body);
      else await api.post(`/${kind}s`, body);
      toast.success(party ? "Saved" : `${kind === "customer" ? "Customer" : "Vendor"} added`);
      onDone();
      onClose();
    } catch (err) {
      toast.error(apiError(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  const toggleProduct = (id: string) => setProductIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <Modal
      open
      onClose={onClose}
      title={party ? `Edit ${t.one}` : `Add ${t.one}`}
      icon={t.icon}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="party-form" icon="check" loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form id="party-form" onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Name" required error={errors.name}>
          <Input autoFocus value={form.name} onChange={set("name")} />
        </Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Phone number" required error={errors.phone}>
            <Input type="tel" inputMode="numeric" value={form.phone} onChange={set("phone")} />
          </Field>
          {kind === "customer" && (
            <Field label="Lorry registration no.">
              <Input value={form.lorryNumber} onChange={set("lorryNumber")} placeholder="TN 58 AB 1234" className="font-code uppercase" />
            </Field>
          )}
        </div>
        <Field label="Address">
          <Textarea rows={2} value={form.address} onChange={set("address")} />
        </Field>
        {kind === "vendor" && (
          <Field label="Products supplied">
            {products.loading && !products.data ? (
              <p className="text-helper-text text-on-surface-variant">Loading products…</p>
            ) : (products.data?.items.length ?? 0) === 0 ? (
              <p className="text-helper-text text-on-surface-variant">Add products first, then pick the ones this vendor supplies.</p>
            ) : (
              <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-0.5">
                {products.data!.items.map((p) => {
                  const on = productIds.includes(p._id);
                  return (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() => toggleProduct(p._id)}
                      aria-pressed={on}
                      className={clsx(
                        "inline-flex items-center gap-1 h-8 px-3 rounded-full border text-helper-text transition-colors",
                        on ? "bg-primary-fixed border-primary text-on-primary-fixed font-semibold" : "border-outline-variant text-on-surface-variant hover:bg-surface-container",
                      )}
                    >
                      {on && <Icon name="check" size={14} />}
                      {p.name}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
        )}
        <Field
          label="Opening balance"
          error={errors.openingBalance}
          hint={kind === "customer" ? "What they already owed when added. Negative for an advance." : "What you already owed them when added. Negative for an advance."}
        >
          <Input inputMode="decimal" prefix="₹" value={form.openingBalance} onChange={set("openingBalance")} placeholder="0" />
        </Field>
        <Field label="Notes">
          <Textarea rows={2} value={form.notes} onChange={set("notes")} placeholder="Optional" />
        </Field>
      </form>
    </Modal>
  );
}

/* ----------------------------------------------------------------- detail */

interface Detail {
  customer?: Customer;
  vendor?: Vendor & { productIds: Product[] };
  account: Account;
  orders?: Order[];
  purchases?: Purchase[];
  payments: Payment[];
}

function PartyModal({
  kind,
  id,
  onClose,
  onEdit,
  onDelete,
}: {
  kind: Party;
  id: string | null;
  onClose: () => void;
  onEdit: (p: Row) => void;
  onDelete: (p: Row) => void;
}) {
  const t = TEXT[kind];
  const navigate = useNavigate();
  const { data, error, loading } = useApi<Detail>(id ? `/${kind}s/${id}` : null);
  const party = (data?.customer ?? data?.vendor) as Row | undefined;
  const bills = (data?.orders ?? data?.purchases ?? []) as (Order | Purchase)[];
  const [tab, setTab] = useState<"bills" | "payments">("bills");

  return (
    <Modal
      open={!!id}
      onClose={onClose}
      title={party?.name ?? t.title}
      subtitle={party?.phone}
      icon={t.icon}
      width="sm:max-w-3xl"
      footer={
        party && (
          <>
            <IconButton icon="delete" label={`Delete ${t.one}`} tone="danger" onClick={() => onDelete(party)} className="mr-auto" />
            <Button variant="secondary" icon="edit" onClick={() => onEdit(party)}>
              Edit
            </Button>
            <Button variant="secondary" icon="payments" onClick={() => navigate(t.payTo(party._id))}>
              {t.payLabel}
            </Button>
            <Button icon="add" onClick={() => navigate(t.newBillTo(party._id))}>
              {t.newBill}
            </Button>
          </>
        )
      }
    >
      {error && <ErrorNote message={error} />}
      {!data && loading && <Spinner />}
      {data && party && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Stat label="Opening balance" value={inr(data.account.openingBalance)} />
            <Stat label="Total billed" value={inr(data.account.totalBilled)} hint={`${data.account.billCount} ${t.billWord.toLowerCase()}`} />
            <Stat label="Total paid" value={inr(data.account.totalPaid)} tone="success" />
            <Stat label={t.owesLabel} value={<Balance value={data.account.outstanding} strong />} emphasis />
          </div>
          <DetailList
            rows={[
              ...(kind === "customer" ? ([["Lorry no.", <span className="font-code">{(party as Customer).lorryNumber || "—"}</span>]] as [string, React.ReactNode][]) : []),
              ...(kind === "vendor"
                ? ([["Supplies", (data.vendor!.productIds ?? []).map((p) => p.name).join(", ") || "—"]] as [string, React.ReactNode][])
                : []),
              ["Address", party.address || "—"],
              ...(party.notes ? ([["Notes", party.notes]] as [string, React.ReactNode][]) : []),
            ]}
          />

          <div>
            <div className="flex gap-1 border-b border-outline-variant mb-3">
              {(["bills", "payments"] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setTab(k)}
                  className={clsx(
                    "h-10 px-3 -mb-px border-b-2 text-body-medium",
                    tab === k ? "border-primary text-primary font-semibold" : "border-transparent text-on-surface-variant",
                  )}
                >
                  {k === "bills" ? `${t.billWord} (${bills.length})` : `Payments (${data.payments.length})`}
                </button>
              ))}
            </div>

            {tab === "bills" &&
              (bills.length === 0 ? (
                <p className="text-body-main text-on-surface-variant">No {t.billWord.toLowerCase()} yet.</p>
              ) : (
                <ul className="divide-y divide-outline-variant/60 rounded-lg border border-outline-variant">
                  {bills.map((b) => {
                    const order = kind === "customer" ? (b as Order) : null;
                    const purchase = kind === "vendor" ? (b as Purchase) : null;
                    const dead = order?.status === "cancelled" || !!purchase?.voided;
                    return (
                      <li key={b._id}>
                        <Link
                          to={order ? `/sales?open=${b._id}` : `/purchases?open=${b._id}`}
                          className={clsx("flex items-center gap-3 px-4 py-3 hover:bg-surface-container-low", dead && "opacity-60")}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-medium">
                              <span className="font-code">{order?.orderNo ?? purchase?.purchaseNo}</span>
                              <span className="ml-2 text-helper-text text-on-surface-variant">{fmtDate(b.date)}</span>
                            </p>
                            <p className="text-helper-text text-on-surface-variant truncate">{b.items.map((i) => i.name).join(", ")}</p>
                          </div>
                          <div className="text-right space-y-1">
                            <p className={clsx("font-semibold tabular", dead && "line-through")}>{inr(b.total)}</p>
                            <div className="flex justify-end gap-1">
                              {order && <OrderStatusPill status={order.status} />}
                              {purchase?.voided && <VoidedPill />}
                              {!dead && <PayStatusPill status={b.payStatus} />}
                            </div>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ))}

            {tab === "payments" &&
              (data.payments.length === 0 ? (
                <p className="text-body-main text-on-surface-variant">No payments yet.</p>
              ) : (
                <ul className="divide-y divide-outline-variant/60 rounded-lg border border-outline-variant">
                  {data.payments.map((p) => (
                    <li key={p._id} className={clsx("flex items-center gap-3 px-4 py-3", p.voided && "opacity-60")}>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">
                          <span className="font-code">{p.paymentNo}</span>
                          <span className="ml-2 text-helper-text text-on-surface-variant">{fmtDate(p.date)}</span>
                        </p>
                        <p className="text-helper-text text-on-surface-variant">
                          {p.mode}
                          {p.reference && ` · ${p.reference}`}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className={clsx("font-semibold tabular text-state-offline", p.voided && "line-through")}>{inr(p.amount)}</p>
                        {p.voided && <VoidedPill />}
                      </div>
                    </li>
                  ))}
                </ul>
              ))}
          </div>
        </div>
      )}
    </Modal>
  );
}
