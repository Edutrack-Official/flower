import { clsx } from "@/lib/clsx";

/** Material Symbols Outlined, loaded once as a variable font in index.html . */
export function Icon({
  name,
  className,
  filled = false,
  size,
}: {
  name: string;
  className?: string;
  filled?: boolean;
  /** Optical size in px. Defaults to the surrounding font size. */
  size?: number;
}) {
  return (
    <span
      aria-hidden="true"
      className={clsx("material-symbols-outlined select-none leading-none", className)}
      style={{
        fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' 400, 'GRAD' 0, 'opsz' ${size ?? 24}`,
        ...(size ? { fontSize: `${size}px` } : {}),
      }}
    >
      {name}
    </span>
  );
}
