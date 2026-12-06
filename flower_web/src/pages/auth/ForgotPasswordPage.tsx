import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { api, apiError } from "@/api/client";
import { Button, Field, Icon, Input } from "@/components/ui";
import { isBlank, isEmail, passwordError, useFormErrors } from "@/lib/validation";
import { clsx } from "@/lib/clsx";
import { AuthCard, AuthLayout } from "./AuthLayout";
import { DevOtpNote, OtpField } from "./OtpField";

type Step = "email" | "code" | "password" | "done";

const STEPS: { id: Step; label: string }[] = [
  { id: "email", label: "Your email" },
  { id: "code", label: "Verify code" },
  { id: "password", label: "New password" },
];

/**
 * Password reset — PAT360's flow, step for step.
 *
 * The code is the server's start to finish: `/auth/forgot-password` takes only
 * an address and emails the code; `/auth/verify-reset-otp` checks it without
 * spending it, so a typo is caught before choosing a password twice;
 * `/auth/reset-password` requires it alongside the new password.
 */
export function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [devOtp, setDevOtp] = useState<string>();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const { errors, validate, clearError } = useFormErrors<"email" | "code" | "password" | "confirm">();

  const address = email.trim().toLowerCase();

  const sendCode = async () => {
    const { data } = await api.post<{ devOtp?: string }>("/auth/forgot-password", { email: address });
    setDevOtp(data.devOtp);
  };

  const submitEmail = async (e: FormEvent) => {
    e.preventDefault();
    const valid = validate([
      isBlank(email) && (["email", "Email is required"] as const),
      !isBlank(email) && !isEmail(email) && (["email", "Enter a valid email address"] as const),
    ]);
    if (!valid) return;
    setBusy(true);
    try {
      await sendCode();
      setStep("code");
      toast.success("A password reset code has been sent to your email.");
    } catch (err) {
      // An unregistered address comes back 404 and belongs on the field.
      validate([["email", apiError(err, "Could not send the code")] as const]);
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate([code.length !== 6 && (["code", "Enter the 6-digit code"] as const)])) return;
    setBusy(true);
    try {
      await api.post("/auth/verify-reset-otp", { email: address, otp: code });
      setStep("password");
    } catch (err) {
      validate([["code", apiError(err, "That code is not valid")] as const]);
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    const pwd = passwordError(password);
    const valid = validate([
      !!pwd && (["password", pwd] as const),
      confirm !== password && (["confirm", "The two passwords do not match"] as const),
    ]);
    if (!valid) return;
    setBusy(true);
    try {
      await api.post("/auth/reset-password", { email: address, otp: code, password });
      setStep("done");
    } catch (err) {
      toast.error(apiError(err, "Could not reset the password"));
    } finally {
      setBusy(false);
    }
  };

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  return (
    <AuthLayout>
      {step !== "done" && (
        <ol className="mb-5 flex items-center gap-2" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s.id} className="flex items-center gap-2 flex-1 last:flex-none">
              <span
                className={clsx(
                  "w-7 h-7 rounded-full grid place-items-center text-helper-text font-semibold shrink-0",
                  i < stepIndex
                    ? "bg-state-offline text-white"
                    : i === stepIndex
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container text-on-surface-variant",
                )}
              >
                {i < stepIndex ? <Icon name="check" size={16} /> : i + 1}
              </span>
              <span
                className={clsx(
                  "text-helper-text whitespace-nowrap",
                  i === stepIndex ? "font-semibold text-on-surface" : "text-on-surface-variant hidden min-[400px]:inline",
                )}
              >
                {s.label}
              </span>
              {i < STEPS.length - 1 && (
                <span className={clsx("h-px flex-1 min-w-2", i < stepIndex ? "bg-state-offline" : "bg-outline-variant")} />
              )}
            </li>
          ))}
        </ol>
      )}

      <AuthCard>
        {step === "email" && (
          <form onSubmit={submitEmail} noValidate>
            <h1 className="text-2xl font-semibold text-on-surface">Reset your password</h1>
            <p className="text-body-main text-on-surface-variant mt-1">We will email a 6-digit code to the address on your account.</p>
            <div className="mt-6 space-y-4">
              <Field label="Email" required error={errors.email}>
                <Input
                  type="email"
                  autoComplete="username"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearError("email");
                  }}
                />
              </Field>
              <Button type="submit" size="lg" loading={busy} className="w-full">
                Send code
              </Button>
            </div>
          </form>
        )}

        {step === "code" && (
          <form onSubmit={submitCode} noValidate>
            <h1 className="text-2xl font-semibold text-on-surface">Enter the code</h1>
            <p className="text-body-main text-on-surface-variant mt-1">
              Sent to <span className="font-medium text-on-surface">{address}</span>. It may take a minute to arrive — check spam too.
            </p>
            <div className="mt-6 space-y-4">
              <DevOtpNote otp={devOtp} />
              <OtpField
                value={code}
                error={errors.code}
                onChange={(v) => {
                  setCode(v);
                  clearError("code");
                }}
              />
              <Button type="submit" size="lg" loading={busy} className="w-full">
                Verify
              </Button>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setCode("");
                  }}
                  className="text-helper-text font-medium text-on-surface-variant hover:underline"
                >
                  Change email
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await sendCode();
                      setCode("");
                      clearError("code");
                      toast.success("A new code is on its way");
                    } catch (err) {
                      toast.error(apiError(err, "Could not resend the code"));
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="text-helper-text font-medium text-primary hover:underline disabled:opacity-50"
                >
                  Resend code
                </button>
              </div>
            </div>
          </form>
        )}

        {step === "password" && (
          <form onSubmit={submitPassword} noValidate>
            <h1 className="text-2xl font-semibold text-on-surface">Choose a new password</h1>
            <p className="text-body-main text-on-surface-variant mt-1">At least 8 characters, including a number.</p>
            <div className="mt-6 space-y-4">
              <Field label="New password" required error={errors.password}>
                <div className="relative">
                  <Input
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearError("password");
                    }}
                    invalid={!!errors.password}
                    className="pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShow((v) => !v)}
                    aria-label={show ? "Hide password" : "Show password"}
                    className="absolute right-1 top-1/2 -translate-y-1/2 p-2 rounded text-on-surface-variant hover:bg-surface-container"
                  >
                    <Icon name={show ? "visibility_off" : "visibility"} size={20} />
                  </button>
                </div>
              </Field>
              <Field label="Confirm new password" required error={errors.confirm}>
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => {
                    setConfirm(e.target.value);
                    clearError("confirm");
                  }}
                />
              </Field>
              <Button type="submit" size="lg" loading={busy} className="w-full">
                Reset password
              </Button>
            </div>
          </form>
        )}

        {step === "done" && (
          <div className="text-center">
            <span className="w-14 h-14 mx-auto grid place-items-center rounded-full bg-state-offline/10 text-state-offline">
              <Icon name="check_circle" size={30} />
            </span>
            <h1 className="mt-4 text-2xl font-semibold text-on-surface">Password changed</h1>
            <p className="mt-1 text-body-main text-on-surface-variant">Sign in with your new password.</p>
            <Link to="/login" className="mt-6 block">
              <Button size="lg" className="w-full">
                Go to sign in
              </Button>
            </Link>
          </div>
        )}
      </AuthCard>

      {step !== "done" && (
        <p className="mt-5 text-center text-helper-text text-on-surface-variant">
          <Link to="/login" className="font-medium text-primary hover:underline">
            Back to sign in
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}
