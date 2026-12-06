import { useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "@/lib/clsx";
import { Icon } from "./Icon";

export interface Option {
  value: string;
  label: string;
  hint?: string;
}

/**
 * A select you can type into — for choosing one of many customers, vendors or
 * products. Arrow keys move, Enter picks, Escape closes.
 */
export function SearchSelect({
  value,
  options,
  onChange,
  placeholder = "Search…",
  invalid,
  autoFocus,
}: {
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  placeholder?: string;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const selected = options.find((o) => o.value === value);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = text.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.hint?.toLowerCase().includes(q));
  }, [options, text]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const pick = (o: Option) => {
    onChange(o.value);
    setOpen(false);
    setText("");
  };

  return (
    <div ref={box} className="relative">
      <Icon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
      <input
        autoFocus={autoFocus}
        value={open ? text : selected?.label ?? ""}
        placeholder={selected ? selected.label : placeholder}
        onFocus={() => {
          setOpen(true);
          setActive(0);
        }}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, filtered.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && open) {
            e.preventDefault();
            if (filtered[active]) pick(filtered[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={clsx(
          "w-full h-11 sm:h-10 pl-9 pr-8 rounded-lg text-[15px] sm:text-body-main bg-surface-container-lowest border transition-colors",
          "placeholder:text-on-surface-variant/70 focus:outline-none",
          invalid ? "border-error" : "border-outline-variant focus:border-primary",
        )}
      />
      <Icon name="expand_more" size={20} className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
      {open && (
        <ul
          role="listbox"
          className="absolute z-modal left-0 right-0 mt-1 max-h-64 overflow-y-auto rounded-lg border border-outline-variant bg-surface-container-lowest shadow-drawer"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2.5 text-helper-text text-on-surface-variant">No matches</li>
          ) : (
            filtered.map((o, i) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(o);
                }}
                onMouseEnter={() => setActive(i)}
                className={clsx(
                  "px-3 py-2 cursor-pointer flex items-center justify-between gap-3",
                  i === active && "bg-surface-container",
                  o.value === value && "text-primary font-semibold",
                )}
              >
                <span className="truncate">{o.label}</span>
                {o.hint && <span className="shrink-0 text-helper-text text-on-surface-variant">{o.hint}</span>}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
