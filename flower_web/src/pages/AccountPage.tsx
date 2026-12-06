import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { api, apiError } from "@/api/client";
import type { AuthUser } from "@/api/types";
import { Button, Card, Field, Input, PageHeader, SectionTitle } from "@/components/ui";
import { useAuth } from "@/contexts/AuthContext";
import { isBlank, isMobile, passwordError, useFormErrors } from "@/lib/validation";

/** Your name, mobile and password. Email is the sign-in identity and stays fixed. */
export function AccountPage() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="Account" subtitle="Your profile and password." />
      <section className="mb-6">
        <SectionTitle>Profile</SectionTitle>
        <Card>
          <ProfileForm />
        </Card>
      </section>
      <section>
        <SectionTitle>Password</SectionTitle>
        <Card>
          <ChangePasswordForm />
        </Card>
      </section>
    </div>
  );
}

function ProfileForm() {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState({ name: user?.name ?? "", mobile: user?.mobile ?? "" });
  const [busy, setBusy] = useState(false);
  const { errors, validate, clearError } = useFormErrors<"name" | "mobile">();

  const set = (k: "name" | "mobile") => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    clearError(k);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const valid = validate([
      isBlank(form.name) && (["name", "Name is required"] as const),
      !isMobile(form.mobile) && (["mobile", "Enter a valid 10-digit mobile number"] as const),
    ]);
    if (!valid) return;
    setBusy(true);
    try {
      const { data } = await api.put<AuthUser>("/auth/profile", form);
      updateUser(data);
      toast.success("Profile saved");
    } catch (err) {
      toast.error(apiError(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Email" hint="Your sign-in email cannot be changed.">
        <Input value={user?.email ?? ""} disabled />
      </Field>
      <Field label="Full name" required error={errors.name}>
        <Input value={form.name} onChange={set("name")} />
      </Field>
      <Field label="Mobile number" required error={errors.mobile}>
        <Input type="tel" inputMode="numeric" value={form.mobile} onChange={set("mobile")} />
      </Field>
      <Button type="submit" loading={busy} className="w-full sm:w-auto">
        Save changes
      </Button>
    </form>
  );
}

function ChangePasswordForm() {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const { errors, validate, clearError } = useFormErrors<"current" | "next" | "confirm">();

  const set = (k: "current" | "next" | "confirm") => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    clearError(k);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const pwd = passwordError(form.next);
    const valid = validate([
      !form.current && (["current", "Enter your current password"] as const),
      !!pwd && (["next", pwd] as const),
      form.confirm !== form.next && (["confirm", "The two passwords do not match"] as const),
    ]);
    if (!valid) return;
    setBusy(true);
    try {
      await api.post("/auth/change-password", { currentPassword: form.current, newPassword: form.next });
      setForm({ current: "", next: "", confirm: "" });
      toast.success("Password changed");
    } catch (err) {
      validate([["current", apiError(err, "Could not change the password")] as const]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Current password" required error={errors.current}>
        <Input type="password" autoComplete="current-password" value={form.current} onChange={set("current")} />
      </Field>
      <Field label="New password" required error={errors.next} hint="8+ characters with a number">
        <Input type="password" autoComplete="new-password" value={form.next} onChange={set("next")} />
      </Field>
      <Field label="Confirm new password" required error={errors.confirm}>
        <Input type="password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} />
      </Field>
      <Button type="submit" variant="secondary" loading={busy} className="w-full sm:w-auto">
        Change password
      </Button>
    </form>
  );
}
