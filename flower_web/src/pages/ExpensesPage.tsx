import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { api, apiError } from "@/api/client";
import { EXPENSE_CATEGORIES, PAYMENT_MODES, type Expense, type ExpenseCategory, type PaymentMode } from "@/api/types";
import { Button, Card, Field, IconButton, Input, PageHeader, SectionTitle, Segmented, Select, Textarea, Toggle } from "@/components/ui";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { DateRange, presetRange, type Range } from "@/components/ui/DateRange";
import { ReasonDialog } from "@/components/ui/Modal";
import { VoidedPill } from "@/components/ui/StatusPill";
import { clsx } from "@/lib/clsx";
import { downloadCsv } from "@/lib/csv";
import { fmtDate, inr, todayISO } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { isAmount } from "@/lib/validation";

interface ExpenseList {
  items: Expense[];
  total: number;
  byCategory: { category: ExpenseCategory; total: number }[];
}

const CATEGORY_ICON: Record<ExpenseCategory, string> = {
  Fuel: "local_gas_station",
  Labour: "engineering",
  Loading: "conveyor_belt",
  Transport: "local_shipping",
  Rent: "home_work",
  Electricity: "bolt",
  Packing: "package_2",
  Maintenance: "build",
  Other: "more_horiz",
};

/** Add an expense, with today's entries beside the form. */
export function AddExpensePage() {
  const today = todayISO();
  const { data, reload } = useApi<ExpenseList>("/expenses", { from: today, to: today });
  const [category, setCategory] = useState<ExpenseCategory>("Fuel");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [mode, setMode] = useState<PaymentMode>("Cash");
  const [paidTo, setPaidTo] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAmount(amount)) return setError("Enter an amount, e.g. 250 or 250.50");
    setBusy(true);
    try {
      await api.post("/expenses", { category, amount, date, mode, paidTo, notes });
      toast.success(`${category} expense of ${inr(Number(amount))} added`);
      setAmount("");
      setPaidTo("");
      setNotes("");
      reload();
    } catch (err) {
      toast.error(apiError(err, "Could not save the expense"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Add Expense"
        subtitle="Fuel, labour, loading, transport and other running costs."
        actions={
          <Link to="/expenses">
            <Button variant="secondary" icon="history">
              Expense history
            </Button>
          </Link>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <Field label="Category" required>
              <div className="grid grid-cols-3 gap-2">
                {EXPENSE_CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    aria-pressed={category === c}
                    className={clsx(
                      "h-16 rounded-lg border flex flex-col items-center justify-center gap-1 text-helper-text transition-colors",
                      category === c
                        ? "border-primary bg-primary-fixed text-on-primary-fixed font-semibold"
                        : "border-outline-variant text-on-surface-variant hover:bg-surface-container",
                    )}
                  >
                    <span className="material-symbols-outlined text-[22px]">{CATEGORY_ICON[c]}</span>
                    {c}
                  </button>
                ))}
              </div>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount" required error={error}>
                <Input
                  inputMode="decimal"
                  prefix="₹"
                  value={amount}
                  autoFocus
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setError(undefined);
                  }}
                />
              </Field>
              <Field label="Date" required>
                <Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
              </Field>
            </div>
            <Field label="Payment mode" required>
              <Segmented value={mode} onChange={setMode} options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))} />
            </Field>
            <Field label="Paid to">
              <Input value={paidTo} onChange={(e) => setPaidTo(e.target.value)} placeholder="Optional — e.g. driver, loader, fuel station" />
            </Field>
            <Field label="Notes">
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
            </Field>
            <Button type="submit" icon="check" loading={busy} className="w-full sm:w-auto">
              Add expense
            </Button>
          </form>
        </Card>

        <section>
          <SectionTitle>Today · {inr(data?.total ?? 0)}</SectionTitle>
          <Card padded={false}>
            {!data || data.items.length === 0 ? (
              <p className="p-6 text-center text-body-main text-on-surface-variant">No expenses recorded today.</p>
            ) : (
              <ul className="divide-y divide-outline-variant/60">
                {data.items.map((e) => (
                  <li key={e._id} className="flex items-center gap-3 px-4 py-3">
                    <span className="w-9 h-9 rounded-full bg-primary-fixed text-primary grid place-items-center">
                      <span className="material-symbols-outlined text-[18px]">{CATEGORY_ICON[e.category]}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{e.category}</p>
                      <p className="text-helper-text text-on-surface-variant truncate">
                        {e.mode}
                        {e.paidTo && ` · ${e.paidTo}`}
                        {e.notes && ` · ${e.notes}`}
                      </p>
                    </div>
                    <p className="font-semibold tabular">{inr(e.amount)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      </div>
    </div>
  );
}

export function ExpensesPage() {
  const [range, setRange] = useState<Range>(presetRange("month"));
  const [category, setCategory] = useState("");
  const [showVoided, setShowVoided] = useState(false);
  const { data, error, loading, reload } = useApi<ExpenseList>("/expenses", {
    category,
    includeVoided: showVoided ? "true" : undefined,
    ...range,
  });
  const [voiding, setVoiding] = useState<Expense | null>(null);

  const columns: Column<Expense>[] = [
    { key: "date", header: "Date", cell: (e) => fmtDate(e.date) },
    {
      key: "category",
      header: "Category",
      cell: (e) => (
        <span className="inline-flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-primary">{CATEGORY_ICON[e.category]}</span>
          {e.category}
        </span>
      ),
    },
    { key: "paidTo", header: "Paid to", cell: (e) => e.paidTo || "—" },
    { key: "mode", header: "Mode", cell: (e) => e.mode },
    { key: "notes", header: "Notes", cell: (e) => <span className="text-helper-text line-clamp-1">{e.notes || "—"}</span> },
    { key: "amount", header: "Amount", align: "right", cell: (e) => <b className={clsx(e.voided && "line-through")}>{inr(e.amount)}</b> },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (e) => (e.voided ? <VoidedPill /> : <IconButton icon="block" label="Void expense" tone="danger" onClick={() => setVoiding(e)} />),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Expense History"
        count={data?.items.length}
        subtitle={data ? `Total ${inr(data.total)} in this view` : undefined}
        actions={
          <>
            <Button
              variant="secondary"
              icon="download"
              disabled={!data?.items.length}
              onClick={() =>
                downloadCsv(
                  `expenses-${range.from || "all"}-${range.to || "all"}`,
                  ["Date", "Category", "Paid to", "Mode", "Amount", "Notes"],
                  (data?.items ?? []).filter((e) => !e.voided).map((e) => [e.date.slice(0, 10), e.category, e.paidTo, e.mode, e.amount, e.notes]),
                )
              }
            >
              Export
            </Button>
            <Link to="/expenses/new">
              <Button icon="add">Add expense</Button>
            </Link>
          </>
        }
      />
      <div className="mb-4 flex flex-col xl:flex-row xl:items-center gap-2">
        <DateRange value={range} onChange={setRange} />
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 xl:ml-auto">
          <div className="sm:w-48">
            <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
              <option value="">All categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </div>
          <div className="sm:w-44">
            <Toggle checked={showVoided} onChange={setShowVoided} label="Show voided" />
          </div>
        </div>
      </div>
      {data && data.byCategory.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {data.byCategory.map((c) => (
            <span key={c.category} className="inline-flex items-center gap-2 h-8 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest text-helper-text">
              <span className="material-symbols-outlined text-[16px] text-primary">{CATEGORY_ICON[c.category]}</span>
              {c.category} <b className="tabular">{inr(c.total)}</b>
            </span>
          ))}
        </div>
      )}
      <DataTable
        rows={data?.items}
        loading={loading}
        error={error}
        columns={columns}
        rowKey={(e) => e._id}
        rowClassName={(e) => !!e.voided && "opacity-60"}
        empty={{ icon: "receipt_long", title: "No expenses in this view", action: <Link to="/expenses/new"><Button icon="add">Add expense</Button></Link> }}
        mobile={(e) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold">{e.category}</p>
              <p className="text-helper-text text-on-surface-variant">
                {fmtDate(e.date)} · {e.mode}
                {e.paidTo && ` · ${e.paidTo}`}
              </p>
            </div>
            <div className="text-right">
              <p className={clsx("font-bold tabular", e.voided && "line-through")}>{inr(e.amount)}</p>
              {e.voided ? <VoidedPill /> : <IconButton icon="block" label="Void expense" tone="danger" onClick={() => setVoiding(e)} />}
            </div>
          </div>
        )}
      />
      <ReasonDialog
        open={!!voiding}
        title="Void expense"
        message={voiding && `${voiding.category} · ${inr(voiding.amount)} on ${fmtDate(voiding.date)}. It stays in the history, struck through, and stops counting.`}
        confirmLabel="Void expense"
        onClose={() => setVoiding(null)}
        onConfirm={async (reason) => {
          await api.post(`/expenses/${voiding!._id}/void`, { reason });
          toast.success("Expense voided");
          reload();
        }}
      />
    </div>
  );
}
