import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "./Icon";
import { Button, Field, Textarea } from "./index";
import { clsx } from "@/lib/clsx";
import { apiError } from "@/api/client";

/**
 * LendBook's Modal: a centred dialog, with one change for phones: below `sm` it is a bottom sheet
 * — full width, anchored to the thumb, the primary action within reach.
 *
 * Header and footer are pinned and only the body scrolls, so "Save" never
 * scrolls off the bottom.
 */
export function Modal({
  open,
  title,
  subtitle,
  icon,
  footer,
  onClose,
  width = "sm:max-w-lg",
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: ReactNode;
  icon?: string;
  footer?: ReactNode;
  onClose: () => void;
  width?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-modal flex items-end sm:items-center justify-center sm:p-6">
      <div className="absolute inset-0 bg-inverse-surface/40 backdrop-blur-[3px]" onClick={onClose} aria-hidden />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={clsx(
          "relative w-full flex flex-col overflow-hidden bg-surface-container-lowest shadow-drawer",
          "max-h-[92vh] rounded-t-2xl sm:rounded-xl sm:border sm:border-outline-variant",
          width,
        )}
      >
        <div className="sm:hidden mx-auto mt-2 h-1 w-10 rounded-full bg-outline-variant" aria-hidden />
        <header className="shrink-0 flex items-start gap-3 px-5 py-4 border-b border-outline-variant">
          {icon && (
            <span className="w-9 h-9 shrink-0 grid place-items-center rounded-lg bg-primary-fixed text-primary">
              <Icon name={icon} size={20} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-semibold text-on-surface truncate">{title}</h2>
            {subtitle && <div className="text-helper-text text-on-surface-variant truncate">{subtitle}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 -mr-2 grid place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container"
          >
            <Icon name="close" size={20} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <footer className="shrink-0 flex flex-wrap items-center justify-end gap-3 px-5 py-3.5 border-t border-outline-variant bg-surface-container-low safe-bottom">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

/**
 * A confirmation that requires a reason — voiding a record, rejecting a
 * request. The reason is what the audit trail and the borrower get to read.
 */
export function ReasonDialog({
  open,
  title,
  message,
  confirmLabel,
  onClose,
  onConfirm,
  tone = "danger",
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
  tone?: "danger" | "primary";
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setReason("");
      setError(undefined);
    }
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return setError("A reason is required");
    setBusy(true);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err) {
      setError(apiError(err, "That did not work"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={title}
      icon={tone === "danger" ? "block" : "help"}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={tone} type="submit" form="reason-form" loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form id="reason-form" onSubmit={submit} className="space-y-4" noValidate>
        <div className="text-body-main text-on-surface-variant">{message}</div>
        <Field label="Reason" required error={error}>
          <Textarea
            autoFocus
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError(undefined);
            }}
          />
        </Field>
      </form>
    </Modal>
  );
}

/** A yes/no confirmation for a destructive action that needs no reason (deleting master data). */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (open) setError(undefined);
  }, [open]);

  return (
    <Modal
      open={open}
      title={title}
      icon="delete"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                onClose();
              } catch (err) {
                setError(apiError(err, "That did not work"));
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-body-main text-on-surface-variant">
        <div>{message}</div>
        {error && <p className="text-error">{error}</p>}
      </div>
    </Modal>
  );
}
