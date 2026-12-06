import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api, apiError } from "@/api/client";
import { PAYMENT_MODES, type Account, type Customer, type Party, type Payment, type PaymentMode, type Vendor } from "@/api/types";
import { Button, ErrorNote, Field, Input, Notice, PageHeader, Segmented, Select, Spinner, Textarea, Toggle } from "@/components/ui";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { DateRange, presetRange, type Range } from "@/components/ui/DateRange";
import { Modal, ReasonDialog } from "@/components/ui/Modal";
import { SearchSelect } from "@/components/ui/SearchSelect";
import { VoidedPill } from "@/components/ui/StatusPill";
import { SearchInput } from "@/components/ui/Toolbar";
import { PrintSheet, SheetFacts } from "@/components/BillView";
import { Balance } from "@/pages/PartiesPage";
import { clsx } from "@/lib/clsx";
import { downloadCsv } from "@/lib/csv";
import { fmtDate, fmtDateTime, inr, todayISO } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { isAmount } from "@/lib/validation";

const TEXT = {
  customer: {
    title: "Customer Payments",
    subtitle: "Money received from customers. Each payment settles their account, oldest bills first.",
    who: "Customer",
    action: "Receive payment",
    receipt: "Payment receipt",
    owes: "Outstanding",
    total: "received",
  },
  vendor: {
    title: "Vendor Payments",
    subtitle: "Money paid to vendors against what you owe them.",
    who: "Vendor",
    action: "Pay vendor",
    receipt: "Payment voucher",
    owes: "You owe",
    total: "paid",
  },
} as const;

const MODE_ICON: Record<PaymentMode, string> = { Cash: "payments", UPI: "qr_code_2", Bank: "account_balance" };

export function PaymentsPage({ party }: { party: Party }) {
  const t = TEXT[party];
  const [params, setParams] = useSearchParams();
  const [range, setRange] = useState<Range>(presetRange("all"));
  const [q, setQ] = useState("");
  const [mode, setMode] = useState("");
  const [showVoided, setShowVoided] = useState(false);
  const { data, error, loading, reload } = useApi<{ items: Payment[] }>(`/payments/${party}`, {
    q,
    mode,
    includeVoided: showVoided ? "true" : undefined,
    ...range,
  });
  const newFor = params.get("new");
  const [recording, setRecording] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);

  useEffect(() => {
    if (newFor !== null) setRecording(true);
  }, [newFor]);

  // Reset filters when switching between the customer and vendor pages.
  useEffect(() => {
    setQ("");
    setMode("");
  }, [party]);

  const live = (data?.items ?? []).filter((p) => !p.voided);
  const total = live.reduce((s, p) => s + p.amount, 0);

  const columns: Column<Payment>[] = [
    { key: "no", header: party === "customer" ? "Receipt" : "Voucher", cell: (p) => <span className="font-code font-medium">{p.paymentNo}</span> },
    { key: "date", header: "Date", cell: (p) => fmtDate(p.date) },
    { key: "party", header: t.who, cell: (p) => <span className="font-medium">{p.partyName}</span> },
    { key: "mode", header: "Mode", cell: (p) => p.mode },
    { key: "ref", header: "Reference", cell: (p) => <span className="text-helper-text">{p.reference || "—"}</span> },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (p) => <b className={clsx("text-state-offline", p.voided && "line-through")}>{inr(p.amount)}</b>,
    },
    { key: "status", header: "", cell: (p) => (p.voided ? <VoidedPill /> : null) },
  ];

  const closeForm = () => {
    setRecording(false);
    if (newFor !== null) setParams({});
  };

  return (
    <div>
      <PageHeader
        title={t.title}
        count={data?.items.length}
        subtitle={data ? `${inr(total)} ${t.total} in this view. ${t.subtitle}` : t.subtitle}
        actions={
          <>
            <Button
              variant="secondary"
              icon="download"
              disabled={!live.length}
              onClick={() =>
                downloadCsv(
                  `${party}-payments-${range.from || "all"}-${range.to || "all"}`,
                  ["No.", "Date", t.who, "Mode", "Reference", "Amount", "Notes"],
                  live.map((p) => [p.paymentNo, p.date.slice(0, 10), p.partyName, p.mode, p.reference, p.amount, p.notes]),
                )
              }
            >
              Export
            </Button>
            <Button icon="add" onClick={() => setRecording(true)}>
              {t.action}
            </Button>
          </>
        }
      />
      <div className="mb-4 flex flex-col xl:flex-row xl:items-center gap-2">
        <DateRange value={range} onChange={setRange} />
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 xl:ml-auto">
          <div className="sm:w-36">
            <Select value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Mode">
              <option value="">All modes</option>
              {PAYMENT_MODES.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
          </div>
          <SearchInput value={q} onChange={setQ} placeholder={`No., ${t.who.toLowerCase()}, reference`} />
          <div className="sm:w-44">
            <Toggle checked={showVoided} onChange={setShowVoided} label="Show voided" />
          </div>
        </div>
      </div>
      <DataTable
        rows={data?.items}
        loading={loading}
        error={error}
        columns={columns}
        rowKey={(p) => p._id}
        onRowClick={(p) => setReceipt(p._id)}
        rowClassName={(p) => !!p.voided && "opacity-60"}
        empty={{ icon: "payments", title: "No payments in this view", action: <Button icon="add" onClick={() => setRecording(true)}>{t.action}</Button> }}
        mobile={(p) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold truncate">{p.partyName}</p>
              <p className="text-helper-text text-on-surface-variant">
                <span className="font-code">{p.paymentNo}</span> · {fmtDate(p.date)} · {p.mode}
              </p>
            </div>
            <div className="text-right">
              <p className={clsx("font-bold tabular text-state-offline", p.voided && "line-through")}>{inr(p.amount)}</p>
              {p.voided && <VoidedPill />}
            </div>
          </div>
        )}
      />

      {recording && (
        <PaymentForm
          party={party}
          initialPartyId={newFor ?? ""}
          onClose={closeForm}
          onDone={(p) => {
            reload();
            closeForm();
            setReceipt(p._id);
          }}
        />
      )}
      <ReceiptModal id={receipt} onClose={() => setReceipt(null)} onChanged={reload} />
    </div>
  );
}

function PaymentForm({
  party,
  initialPartyId,
  onClose,
  onDone,
}: {
  party: Party;
  initialPartyId: string;
  onClose: () => void;
  onDone: (p: Payment) => void;
}) {
  const t = TEXT[party];
  const parties = useApi<{ items: (Customer | Vendor)[] }>(`/${party}s`);
  const [partyId, setPartyId] = useState(initialPartyId);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayISO());
  const [mode, setMode] = useState<PaymentMode>("Cash");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<{ party?: string; amount?: string }>({});
  const [busy, setBusy] = useState(false);

  const chosen = parties.data?.items.find((p) => p._id === partyId);
  const owed = chosen?.outstanding ?? 0;
  // Those who owe something first, largest first; then the rest by name.
  const options = [...(parties.data?.items ?? [])]
    .sort((a, b) => Math.max(0, b.outstanding ?? 0) - Math.max(0, a.outstanding ?? 0) || a.name.localeCompare(b.name))
    .map((p) => ({ value: p._id, label: p.name, hint: (p.outstanding ?? 0) > 0 ? inr(p.outstanding) : "settled" }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!partyId) next.party = `Choose a ${t.who.toLowerCase()}`;
    else if (owed <= 0) next.party = "Nothing is outstanding for them";
    if (!isAmount(amount)) next.amount = "Enter an amount, e.g. 1500 or 1500.50";
    else if (chosen && Number(amount) > owed) next.amount = `Only ${inr(owed)} is outstanding`;
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const { data } = await api.post<Payment>(`/payments/${party}`, { partyId, amount, date, mode, reference, notes });
      toast.success(`${data.paymentNo} recorded`);
      onDone(data);
    } catch (err) {
      toast.error(apiError(err, "Could not record the payment"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t.action}
      icon="payments"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="payment-form" icon="check" loading={busy}>
            Save payment
          </Button>
        </>
      }
    >
      {parties.error && <ErrorNote message={parties.error} />}
      {!parties.data && parties.loading && <Spinner />}
      {parties.data && (
        <form id="payment-form" onSubmit={submit} className="space-y-4" noValidate>
          <Field label={t.who} required error={errors.party}>
            <SearchSelect
              autoFocus={!partyId}
              value={partyId}
              options={options}
              invalid={!!errors.party}
              onChange={(v) => {
                setPartyId(v);
                setErrors((x) => ({ ...x, party: undefined }));
              }}
            />
          </Field>
          {chosen && (
            <Notice tone={owed > 0 ? "warning" : "success"} icon="account_balance_wallet">
              {t.owes}: <Balance value={owed} strong />
            </Notice>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount" required error={errors.amount}>
              <Input
                inputMode="decimal"
                prefix="₹"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setErrors((x) => ({ ...x, amount: undefined }));
                }}
              />
            </Field>
            <Field label="Date" required>
              <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>
          {owed > 0 && (
            <div className="-mt-2 flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setAmount(String(owed))}>
                Full amount {inr(owed)}
              </Button>
            </div>
          )}
          <Field label="Payment mode" required>
            <Segmented value={mode} onChange={setMode} options={PAYMENT_MODES.map((m) => ({ value: m, label: m, icon: MODE_ICON[m] }))} />
          </Field>
          {mode !== "Cash" && (
            <Field label={mode === "UPI" ? "UPI transaction ID" : "Bank reference"}>
              <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Optional" />
            </Field>
          )}
          <Field label="Notes">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
          </Field>
        </form>
      )}
    </Modal>
  );
}

interface ReceiptData {
  payment: Payment;
  party: { name: string; phone: string; address: string; lorryNumber?: string } | null;
  account: Account | null;
}

function ReceiptModal({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const { data, error, loading, reload } = useApi<ReceiptData>(id ? `/payment/${id}` : null);
  const [voiding, setVoiding] = useState(false);
  const p = data?.payment;
  const t = p ? TEXT[p.party] : TEXT.customer;

  return (
    <Modal
      open={!!id}
      onClose={onClose}
      title={p ? `${t.receipt} ${p.paymentNo}` : "Receipt"}
      icon="receipt"
      footer={
        p && (
          <>
            {!p.voided && (
              <Button variant="ghost" className="mr-auto !text-error" icon="block" onClick={() => setVoiding(true)}>
                Void
              </Button>
            )}
            <Button icon="print" onClick={() => window.print()}>
              Print
            </Button>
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
          <PrintSheet title={t.receipt} number={p.paymentNo} date={p.date}>
            <p className="mb-4 text-body-main">
              {p.party === "customer" ? "Received from" : "Paid to"} <b>{p.partyName}</b> the sum of
            </p>
            <p className={clsx("mb-4 text-3xl font-extrabold tabular text-primary", p.voided && "line-through")}>{inr(p.amount)}</p>
            <SheetFacts
              rows={[
                ["Mode", p.mode],
                ["Reference", p.reference],
                ["Phone", data.party?.phone],
                ...(p.party === "customer" ? ([["Lorry no.", data.party?.lorryNumber]] as [string, string | undefined][]) : []),
                [`${t.owes} now`, data.account ? <Balance value={data.account.outstanding} /> : "—"],
                ["Recorded by", p.recordedByName],
              ]}
            />
            {p.notes && <p className="text-helper-text text-on-surface-variant">Note: {p.notes}</p>}
          </PrintSheet>
        </div>
      )}
      <ReasonDialog
        open={voiding}
        title={`Void ${p?.paymentNo ?? "payment"}`}
        message="The payment stays in the history, struck through, and no longer reduces the balance."
        confirmLabel="Void payment"
        onClose={() => setVoiding(false)}
        onConfirm={async (reason) => {
          await api.post(`/payment/${id}/void`, { reason });
          toast.success("Payment voided");
          reload();
          onChanged();
        }}
      />
    </Modal>
  );
}
