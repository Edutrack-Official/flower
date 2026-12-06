import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { apiError } from "@/api/client";
import { Button, Field, Icon, Input } from "@/components/ui";
import { useAuth } from "@/contexts/AuthContext";
import { isBlank, isEmail, useFormErrors } from "@/lib/validation";
import { AuthCard, AuthLayout } from "./AuthLayout";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { errors, validate, clearError } = useFormErrors<"email" | "password">();

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const valid = validate([
      isBlank(email) && (["email", "Email is required"] as const),
      !isBlank(email) && !isEmail(email) && (["email", "Enter a valid email address"] as const),
      !password && (["password", "Password is required"] as const),
    ]);
    if (!valid) return;

    setError(null);
    setBusy(true);
    try {
      const user = await login(email, password);
      toast.success(`Welcome back, ${user.name.split(" ")[0]}`);
      navigate("/", { replace: true });
    } catch (err) {
      setError(apiError(err, "Sign in failed. Check your email and password."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <AuthCard>
        <h1 className="text-[1.75rem] sm:text-[2rem] font-bold leading-tight tracking-tight text-on-surface">Welcome back</h1>
        <p className="mt-1.5 text-[15px] text-on-surface-variant">Sign in to run today's orders, purchases and payments.</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          <Field label="Email" error={errors.email}>
            <Input
              type="email"
              autoComplete="username"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearError("email");
              }}
              className="!h-12"
            />
          </Field>

          <Field label="Password" error={errors.password}>
            <div className="relative">
              <Input
                type={show ? "text" : "password"}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearError("password");
                }}
                invalid={!!errors.password}
                className="!h-12 pr-12"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-2 text-on-surface-variant hover:bg-surface-container"
                aria-label={show ? "Hide password" : "Show password"}
              >
                <Icon name={show ? "visibility_off" : "visibility"} size={22} />
              </button>
            </div>
          </Field>

          <div className="flex justify-end">
            <Link to="/forgot-password" className="text-body-main font-semibold text-primary hover:underline">
              Forgot password?
            </Link>
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-error/30 bg-error-container px-4 py-3">
              <Icon name="error" size={18} className="mt-0.5 shrink-0 text-error" />
              <p className="text-body-main text-on-error-container">{error}</p>
            </div>
          )}

          <Button type="submit" size="lg" loading={busy} className="w-full">
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </form>

      </AuthCard>
    </AuthLayout>
  );
}
