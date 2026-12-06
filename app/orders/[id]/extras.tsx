import type { OrderDetail } from "@/lib/orders/queries";
import type { Actor } from "@/lib/orders/stateMachine";

/** Dispute and review panels (trust phase). */
export function OrderExtras(_: { order: OrderDetail; actor: Actor; canDispute: boolean; userId: string }) {
  return null;
}
