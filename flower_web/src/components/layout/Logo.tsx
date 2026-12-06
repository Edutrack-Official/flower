import { clsx } from "@/lib/clsx";

export const APP_NAME = "BPPS Flower App";

/** A five-petal flower on a rose tile. Same artwork as `public/favicon.svg`. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={clsx("shrink-0", className)} aria-hidden>
      <rect width="64" height="64" rx="14" fill="#a3195b" />
      <g fill="#fff">
        <circle cx="32" cy="20" r="8" />
        <circle cx="43.4" cy="28.3" r="8" />
        <circle cx="39" cy="41.7" r="8" />
        <circle cx="25" cy="41.7" r="8" />
        <circle cx="20.6" cy="28.3" r="8" />
      </g>
      <circle cx="32" cy="31.5" r="6" fill="#f9b233" />
    </svg>
  );
}

export function Logo({ size = 32, subtitle, className }: { size?: number; subtitle?: string; className?: string }) {
  return (
    <span className={clsx("flex items-center gap-3 min-w-0", className)}>
      <LogoMark size={size} />
      <span className="min-w-0">
        <span className="block text-lg font-bold leading-none text-on-surface">{APP_NAME}</span>
        {subtitle && (
          <span className="block mt-0.5 text-[10px] font-medium uppercase tracking-wider text-on-surface-variant">{subtitle}</span>
        )}
      </span>
    </span>
  );
}
