import { clsx } from "@/lib/clsx";
import { monthStartISO, shiftISO, todayISO } from "@/lib/format";

export interface Range {
  from: string;
  to: string;
}

/** Quick periods first, then exact dates. An empty range means all time. */
export function presetRange(preset: "today" | "week" | "month" | "all"): Range {
  const today = todayISO();
  if (preset === "today") return { from: today, to: today };
  if (preset === "week") return { from: shiftISO(today, -6), to: today };
  if (preset === "month") return { from: monthStartISO(), to: today };
  return { from: "", to: "" };
}

const PRESETS = [
  { id: "today", label: "Today" },
  { id: "week", label: "7 days" },
  { id: "month", label: "This month" },
  { id: "all", label: "All time" },
] as const;

export function DateRange({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  const current = PRESETS.find((p) => {
    const r = presetRange(p.id);
    return r.from === value.from && r.to === value.to;
  })?.id;

  const input =
    "h-10 px-2.5 rounded-lg text-body-main bg-surface-container-lowest border border-outline-variant focus:border-primary focus:outline-none";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex gap-1 p-1 rounded-lg bg-surface-container">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onChange(presetRange(p.id))}
            className={clsx(
              "h-8 px-2.5 rounded-md text-helper-text font-medium whitespace-nowrap transition-colors",
              current === p.id ? "bg-surface-container-lowest text-primary font-semibold shadow-card" : "text-on-surface-variant hover:text-on-surface",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        <input type="date" aria-label="From date" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} className={input} />
        <span className="text-on-surface-variant">–</span>
        <input type="date" aria-label="To date" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} className={input} />
      </div>
    </div>
  );
}
