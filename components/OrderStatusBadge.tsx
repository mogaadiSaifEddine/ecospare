import { useTranslations } from "next-intl";
import type { OrderStatus } from "@prisma/client";

const color: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "bg-slate-100 text-slate-800",
  PAID: "bg-sky-100 text-sky-900",
  SHIPPED: "bg-indigo-100 text-indigo-900",
  DELIVERED: "bg-amber-100 text-amber-900",
  DISPUTED: "bg-red-100 text-red-900",
  COMPLETED: "bg-brand-100 text-brand-900",
  REFUNDED: "bg-purple-100 text-purple-900",
  CANCELLED: "bg-slate-200 text-slate-700",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const t = useTranslations("orderStatus");
  return <span className={`badge ${color[status]}`} data-testid="order-status" data-status={status}>{t(status)}</span>;
}
