import { cloneElement, isValidElement } from "react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactElement,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { Icon } from "./Icon";
import { clsx } from "@/lib/clsx";

/**
 * Shared primitives, shared with LendBook:
 * cards rounded-lg with a 1px outline and soft lift; buttons and inputs
 * rounded and never pill-shaped; status pills a tinted background with
 * high-contrast text.
 */

/* ------------------------------------------------------------------ Card */

export function Card({
  children,
  className,
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <div
      className={clsx(
        "bg-surface-container-lowest border border-outline-variant rounded-xl shadow-card",
        padded && "p-4 sm:p-card-padding",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <h2 className="text-section-header uppercase text-on-surface-variant">{children}</h2>
      {action}
    </div>
  );
}

/* ---------------------------------------------------------------- Button */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "success";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary text-on-primary hover:bg-on-primary-fixed-variant disabled:bg-outline",
  secondary:
    "bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container",
  ghost: "text-on-surface-variant hover:bg-surface-container",
  danger: "bg-error text-on-error hover:brightness-95",
  success: "bg-state-offline text-white hover:brightness-95",
};

const SIZES: Record<Size, string> = {
  sm: "h-9 px-3 text-helper-text",
  md: "h-10 px-4 text-body-medium",
  lg: "h-12 px-5 text-[15px] font-semibold",
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  icon,
  loading,
  className,
  disabled,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  icon?: string;
  loading?: boolean;
}) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors",
        "disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99]",
        SIZES[size],
        VARIANTS[variant],
        className,
      )}
    >
      {loading ? (
        <Icon name="progress_activity" size={18} className="animate-spin" />
      ) : (
        icon && <Icon name={icon} size={18} />
      )}
      {children}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  tone = "neutral",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: string;
  label: string;
  tone?: "neutral" | "primary" | "success" | "danger";
}) {
  const tones = {
    neutral: "text-on-surface-variant hover:bg-surface-container",
    primary: "text-primary hover:bg-primary/10",
    success: "text-state-offline hover:bg-state-offline/10",
    danger: "text-error hover:bg-error-container/50",
  };
  return (
    <button
      type="button"
      {...rest}
      title={label}
      aria-label={label}
      className={clsx(
        "w-9 h-9 grid place-items-center rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed",
        tones[tone],
        className,
      )}
    >
      <Icon name={icon} size={20} />
    </button>
  );
}

/* ------------------------------------------------------------------- Pill */

export type PillTone = "neutral" | "success" | "warning" | "danger" | "info" | "purple";

const PILL_TONES: Record<PillTone, string> = {
  neutral: "bg-surface-container-high text-on-surface-variant",
  success: "bg-state-offline/10 text-state-offline",
  warning: "bg-state-review/10 text-state-review",
  danger: "bg-error/10 text-error",
  info: "bg-state-config/10 text-state-config",
  purple: "bg-state-visibility/10 text-state-visibility",
};

export function Pill({
  children,
  tone = "neutral",
  icon,
  className,
}: {
  children: ReactNode;
  tone?: PillTone;
  icon?: string;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded text-label-caps uppercase whitespace-nowrap",
        PILL_TONES[tone],
        className,
      )}
    >
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

/* ----------------------------------------------------------------- Inputs */

export function Field({
  label,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="block mb-1.5 text-helper-text font-medium text-on-surface-variant">
        {label}
        {required && <span className="text-error ml-0.5">*</span>}
      </span>
      {error && isValidElement(children) && typeof children.type !== "string"
        ? cloneElement(children as ReactElement<{ invalid?: boolean }>, { invalid: true })
        : children}
      {error ? (
        <span className="mt-1 block text-helper-text text-error">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-helper-text text-on-surface-variant">{hint}</span>
      )}
    </label>
  );
}

const controlClass = (invalid?: boolean) =>
  clsx(
    "w-full rounded-lg text-[15px] sm:text-body-main bg-surface-container-lowest",
    "border transition-colors placeholder:text-on-surface-variant/70",
    "focus:outline-none focus:ring-0",
    invalid ? "border-error focus:border-error" : "border-outline-variant focus:border-primary",
    "disabled:bg-surface-container disabled:text-on-surface-variant disabled:cursor-not-allowed",
  );

export function Input({
  invalid,
  className,
  prefix,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "prefix"> & { invalid?: boolean; prefix?: string }) {
  const input = (
    <input
      {...rest}
      className={clsx(controlClass(invalid), "h-11 sm:h-10 px-3", prefix && "pl-8", className)}
    />
  );
  if (!prefix) return input;
  return (
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none">
        {prefix}
      </span>
      {input}
    </div>
  );
}

export function Textarea({
  invalid,
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea rows={3} {...rest} className={clsx(controlClass(invalid), "px-3 py-2 resize-y", className)} />;
}

export function Select({
  invalid,
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <div className="relative">
      <select
        {...rest}
        className={clsx(controlClass(invalid), "h-11 sm:h-10 pl-3 pr-9 appearance-none", className)}
      >
        {children}
      </select>
      <Icon
        name="expand_more"
        size={20}
        className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
      />
    </div>
  );
}

/** Two-to-four mutually exclusive choices shown side by side. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; icon?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="grid gap-1 p-1 rounded-lg bg-surface-container" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={clsx(
            "h-9 rounded-md text-body-medium flex items-center justify-center gap-1.5 transition-colors",
            value === o.value
              ? "bg-surface-container-lowest text-primary font-semibold shadow-card"
              : "text-on-surface-variant hover:text-on-surface",
          )}
        >
          {o.icon && <Icon name={o.icon} size={18} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* --------------------------------------------------------- Empty / loading */

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="text-center py-12 px-6">
      <div className="w-12 h-12 mx-auto rounded-full bg-surface-container grid place-items-center mb-3">
        <Icon name={icon} size={24} className="text-on-surface-variant" />
      </div>
      <p className="text-body-medium font-semibold text-on-surface">{title}</p>
      {description && (
        <p className="mt-1 text-helper-text text-on-surface-variant max-w-sm mx-auto">{description}</p>
      )}
      {action && <div className="mt-4 inline-flex">{action}</div>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-on-surface-variant">
      <Icon name="progress_activity" size={20} className="animate-spin" />
      {label && <span className="text-body-main">{label}</span>}
    </div>
  );
}

export function ErrorNote({ title = "Could not load", message }: { title?: string; message: string }) {
  return (
    <div className="flex gap-3 rounded-lg border border-error/30 bg-error-container/40 p-4">
      <Icon name="error" size={20} className="text-error shrink-0" />
      <div className="min-w-0">
        <p className="text-body-medium font-semibold text-on-error-container">{title}</p>
        <p className="mt-0.5 text-helper-text text-on-error-container/90 break-words">{message}</p>
      </div>
    </div>
  );
}

export function Notice({
  tone = "info",
  icon,
  children,
  action,
}: {
  tone?: "info" | "warning" | "success" | "danger";
  icon?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const tones = {
    info: "border-primary/25 bg-primary-fixed/60 text-on-surface [&_.ico]:text-primary",
    warning: "border-state-review/30 bg-state-review/10 text-on-surface [&_.ico]:text-state-review",
    success: "border-state-offline/30 bg-state-offline/10 text-on-surface [&_.ico]:text-state-offline",
    danger: "border-error/30 bg-error-container/50 text-on-error-container [&_.ico]:text-error",
  };
  const icons = { info: "info", warning: "schedule", success: "verified", danger: "error" };
  return (
    <div className={clsx("flex items-start gap-3 rounded-xl border px-4 py-3", tones[tone])}>
      <Icon name={icon ?? icons[tone]} size={20} className="ico mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 text-body-main">{children}</div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------ Page header */

export function PageHeader({
  title,
  count,
  subtitle,
  actions,
}: {
  title: string;
  count?: number;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
      <div className="min-w-0">
        <h1 className="text-page-title text-on-surface truncate">
          {title}
          {count !== undefined && (
            <span className="ml-1.5 text-base font-medium text-on-surface-variant align-baseline">({count})</span>
          )}
        </h1>
        {subtitle && <p className="text-helper-text text-on-surface-variant mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

/* -------------------------------------------------------------- Figures */

/** One labelled amount. `tone` colours the figure, not the card. */
export function Stat({
  label,
  value,
  hint,
  icon,
  tone = "default",
  emphasis,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: string;
  tone?: "default" | "primary" | "success" | "warning" | "danger";
  emphasis?: boolean;
}) {
  const tones = {
    default: "text-on-surface",
    primary: "text-primary",
    success: "text-state-offline",
    warning: "text-state-review",
    danger: "text-error",
  };
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-helper-text text-on-surface-variant">
        {icon && <Icon name={icon} size={16} />}
        <span>{label}</span>
      </p>
      <p className={clsx("mt-1 font-bold tabular break-words", emphasis ? "text-xl sm:text-2xl" : "text-base sm:text-lg", tones[tone])}>{value}</p>
      {hint && <p className="mt-0.5 text-helper-text text-on-surface-variant">{hint}</p>}
    </div>
  );
}

/** Label/value rows for detail panels. */
export function DetailList({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-outline-variant/60">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-start justify-between gap-4 py-2.5">
          <dt className="text-helper-text text-on-surface-variant shrink-0 pt-0.5">{k}</dt>
          <dd className="text-body-medium text-on-surface text-right min-w-0 break-words tabular">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Progress({ value, tone = "primary" }: { value: number; tone?: "primary" | "success" | "danger" }) {
  const pct = Math.max(0, Math.min(100, value * 100));
  const tones = { primary: "bg-primary", success: "bg-state-offline", danger: "bg-error" };
  return (
    <div className="h-2 rounded-full bg-surface-container-high overflow-hidden" role="progressbar" aria-valuenow={Math.round(pct)}>
      <div className={clsx("h-full rounded-full transition-[width]", tones[tone])} style={{ width: `${pct}%` }} />
    </div>
  );
}

export { Icon };

/** On/off switch with its label beside it — the whole row is the hit target. */
export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-start gap-3 text-left"
    >
      <span
        className={clsx(
          "mt-0.5 relative w-10 h-6 shrink-0 rounded-full transition-colors",
          checked ? "bg-primary" : "bg-outline-variant",
        )}
      >
        <span
          className={clsx(
            "absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform",
            checked && "translate-x-4",
          )}
        />
      </span>
      <span className="min-w-0">
        <span className="block text-body-medium text-on-surface">{label}</span>
        {description && <span className="block text-helper-text text-on-surface-variant">{description}</span>}
      </span>
    </button>
  );
}
