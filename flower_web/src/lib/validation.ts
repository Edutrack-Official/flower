import { useCallback, useState } from "react";

/**
 * Field-level form errors, as in PAT360's `lib/validation.ts`: one rule list,
 * the first failure per field wins, and editing a field clears its message.
 */

export type FieldErrors<K extends string> = Partial<Record<K, string>>;
export type Rule<K extends string> = readonly [K, string] | null | false | undefined;

export function useFormErrors<K extends string>() {
  const [errors, setErrors] = useState<FieldErrors<K>>({});

  const validate = useCallback((rules: readonly Rule<K>[]) => {
    const next: FieldErrors<K> = {};
    for (const rule of rules) {
      if (!rule) continue;
      const [field, message] = rule;
      if (next[field] === undefined) next[field] = message;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }, []);

  const clearError = useCallback((field: K) => {
    setErrors((prev) => {
      if (prev[field] === undefined) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  return { errors, validate, clearError, setErrors };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MOBILE = /^(?:\+?91[-\s]?)?[6-9]\d{9}$/;

export const isBlank = (value: string | undefined | null) => !value || !value.trim();
export const isEmail = (value: string) => EMAIL.test(value.trim());
export const isMobile = (value: string) => MOBILE.test(value.replace(/[\s-]/g, ""));

/** Positive, at most two decimals. */
export const isAmount = (value: string) => /^\d+(\.\d{1,2})?$/.test(value.trim()) && Number(value) > 0;

export const passwordError = (password: string): string | null => {
  if (!password) return "Choose a password";
  if (password.length < 8) return "Use at least 8 characters";
  if (!/[0-9]/.test(password)) return "Include at least one number";
  return null;
};
