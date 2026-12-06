import { useEffect, useState } from "react";
import { clsx } from "@/lib/clsx";
import { Icon } from "./Icon";

/** Status tabs that scroll sideways on a phone instead of wrapping into rows. */
export function FilterTabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex gap-1 overflow-x-auto scrollbar-hidden border-b border-outline-variant">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "h-10 px-3 -mb-px border-b-2 text-body-medium whitespace-nowrap transition-colors",
            value === o.value
              ? "border-primary text-primary font-semibold"
              : "border-transparent text-on-surface-variant hover:text-on-surface",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Debounced search box: the list refetches once typing pauses, not per keystroke. */
export function SearchInput({
  value,
  onChange,
  placeholder = "Search",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => text !== value && onChange(text), 300);
    return () => clearTimeout(t);
  }, [text, value, onChange]);

  return (
    <div className="relative w-full sm:w-72">
      <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="w-full h-10 pl-10 pr-3 rounded-lg text-body-main bg-surface-container-lowest border border-outline-variant focus:border-primary focus:outline-none"
      />
    </div>
  );
}
