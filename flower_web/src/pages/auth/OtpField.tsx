import { Field, Input } from "@/components/ui";

/** The six-digit code box, styled as in PAT360's reset flow. */
export function OtpField({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <Field label="6-digit code" required error={error}>
      <Input
        autoFocus
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="123456"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        className="font-code tracking-[0.4em] text-center !h-12 text-lg"
      />
    </Field>
  );
}

/** Shown only when the server runs without a mail key and echoes the code back (local dev). */
export function DevOtpNote({ otp }: { otp?: string }) {
  if (!otp) return null;
  return (
    <p className="rounded-lg border border-dashed border-state-review/50 bg-state-review/10 px-3 py-2 text-helper-text text-on-surface">
      Dev mode — email is not configured. Your code is <span className="font-code font-bold">{otp}</span>
    </p>
  );
}
