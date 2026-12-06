import type { OrderStatus, PayStatus } from "@/api/types";
import { Pill, type PillTone } from "./index";

const ORDER: Record<OrderStatus, { tone: PillTone; label: string; icon: string }> = {
  pending: { tone: "warning", label: "Pending", icon: "schedule" },
  delivered: { tone: "success", label: "Delivered", icon: "local_shipping" },
  cancelled: { tone: "neutral", label: "Cancelled", icon: "block" },
};

export function OrderStatusPill({ status }: { status: OrderStatus }) {
  const s = ORDER[status];
  return (
    <Pill tone={s.tone} icon={s.icon}>
      {s.label}
    </Pill>
  );
}

const PAY: Record<PayStatus, { tone: PillTone; label: string }> = {
  paid: { tone: "success", label: "Paid" },
  partial: { tone: "info", label: "Partly paid" },
  unpaid: { tone: "danger", label: "Unpaid" },
};

export function PayStatusPill({ status }: { status?: PayStatus }) {
  if (!status) return null;
  const s = PAY[status];
  return <Pill tone={s.tone}>{s.label}</Pill>;
}

export function VoidedPill({ label = "Voided" }: { label?: string }) {
  return (
    <Pill tone="danger" icon="block">
      {label}
    </Pill>
  );
}
