import type { ListingStatus, OrderStatus, PaymentStatus } from "@prisma/client";

/**
 * Single source of truth for order transitions.
 *
 *   PENDING_PAYMENT ─PAYMENT_SUCCEEDED→ PAID ─SHIP→ SHIPPED ─DELIVER→ DELIVERED ─CONFIRM|AUTO_RELEASE→ COMPLETED
 *   PENDING_PAYMENT ─PAYMENT_FAILED|CANCEL→ CANCELLED
 *   DELIVERED ─OPEN_DISPUTE→ DISPUTED ─RESOLVE_REFUND→ REFUNDED
 *                                     └RESOLVE_RELEASE→ COMPLETED
 *
 * This module is pure (no DB access): it validates a transition and describes its side effects.
 * lib/orders/service.ts applies them atomically.
 */

export type Actor = "BUYER" | "SELLER" | "SYSTEM" | "STAFF";

export type OrderEventType =
  | "PAYMENT_SUCCEEDED"
  | "PAYMENT_FAILED"
  | "CANCEL"
  | "SHIP"
  | "DELIVER"
  | "CONFIRM"
  | "AUTO_RELEASE"
  | "OPEN_DISPUTE"
  | "RESOLVE_REFUND"
  | "RESOLVE_RELEASE";

type Rule = { from: OrderStatus[]; to: OrderStatus; actors: Actor[] };

export const TRANSITIONS: Record<OrderEventType, Rule> = {
  PAYMENT_SUCCEEDED: { from: ["PENDING_PAYMENT"], to: "PAID", actors: ["SYSTEM"] },
  PAYMENT_FAILED: { from: ["PENDING_PAYMENT"], to: "CANCELLED", actors: ["SYSTEM"] },
  CANCEL: { from: ["PENDING_PAYMENT"], to: "CANCELLED", actors: ["BUYER", "SYSTEM", "STAFF"] },
  SHIP: { from: ["PAID"], to: "SHIPPED", actors: ["SELLER"] },
  // Courier: buyer confirms receipt, courier webhook (SYSTEM) or staff. Meet-up: seller enters the buyer's handover code.
  DELIVER: { from: ["SHIPPED"], to: "DELIVERED", actors: ["BUYER", "SELLER", "SYSTEM", "STAFF"] },
  CONFIRM: { from: ["DELIVERED"], to: "COMPLETED", actors: ["BUYER"] },
  AUTO_RELEASE: { from: ["DELIVERED"], to: "COMPLETED", actors: ["SYSTEM"] },
  OPEN_DISPUTE: { from: ["DELIVERED"], to: "DISPUTED", actors: ["BUYER"] },
  RESOLVE_REFUND: { from: ["DISPUTED"], to: "REFUNDED", actors: ["STAFF"] },
  RESOLVE_RELEASE: { from: ["DISPUTED"], to: "COMPLETED", actors: ["STAFF"] },
};

export class IllegalTransitionError extends Error {
  constructor(
    public readonly from: OrderStatus,
    public readonly event: OrderEventType,
    public readonly reason: "STATE" | "ACTOR" | "WINDOW_OPEN" | "WINDOW_CLOSED",
  ) {
    super(`Illegal order transition: ${event} from ${from} (${reason})`);
    this.name = "IllegalTransitionError";
  }
}

export type TransitionEffects = {
  to: OrderStatus;
  listingStatus?: ListingStatus | "ACTIVE_IF_RELIST";
  chargeStatus?: PaymentStatus;
  stamp?: "paidAt" | "shippedAt" | "deliveredAt" | "completedAt";
  /** Delivered: start the buyer confirmation window. */
  startReleaseWindow?: boolean;
  /** Completed: schedule the seller payout. */
  schedulePayout?: boolean;
  /** Refunded: issue a refund to the buyer. */
  refund?: boolean;
};

const EFFECTS: Record<OrderEventType, Omit<TransitionEffects, "to">> = {
  PAYMENT_SUCCEEDED: { listingStatus: "RESERVED", chargeStatus: "HELD", stamp: "paidAt" },
  PAYMENT_FAILED: { chargeStatus: "FAILED" },
  CANCEL: {},
  SHIP: { stamp: "shippedAt" },
  DELIVER: { stamp: "deliveredAt", startReleaseWindow: true },
  CONFIRM: { listingStatus: "SOLD", stamp: "completedAt", schedulePayout: true },
  AUTO_RELEASE: { listingStatus: "SOLD", stamp: "completedAt", schedulePayout: true },
  OPEN_DISPUTE: {},
  RESOLVE_REFUND: { listingStatus: "ACTIVE_IF_RELIST", chargeStatus: "REFUNDED", refund: true },
  RESOLVE_RELEASE: { listingStatus: "SOLD", stamp: "completedAt", schedulePayout: true },
};

export function canTransition(status: OrderStatus, event: OrderEventType, actor: Actor) {
  const rule = TRANSITIONS[event];
  return rule.from.includes(status) && rule.actors.includes(actor);
}

/**
 * Validates a transition and returns its effects. Throws IllegalTransitionError otherwise.
 * `releaseAt` guards the 72 h window: disputes only before it, auto-release only after it.
 */
export function transition(
  order: { status: OrderStatus; releaseAt?: Date | null },
  event: OrderEventType,
  actor: Actor,
  now: Date = new Date(),
): TransitionEffects {
  const rule = TRANSITIONS[event];
  if (!rule.from.includes(order.status)) throw new IllegalTransitionError(order.status, event, "STATE");
  if (!rule.actors.includes(actor)) throw new IllegalTransitionError(order.status, event, "ACTOR");
  if (event === "OPEN_DISPUTE" && order.releaseAt && now >= order.releaseAt)
    throw new IllegalTransitionError(order.status, event, "WINDOW_CLOSED");
  if (event === "AUTO_RELEASE" && (!order.releaseAt || now < order.releaseAt))
    throw new IllegalTransitionError(order.status, event, "WINDOW_OPEN");
  return { to: rule.to, ...EFFECTS[event] };
}

/** Events an actor may trigger from a status (used to decide which buttons to show). */
export function availableEvents(status: OrderStatus, actor: Actor): OrderEventType[] {
  return (Object.keys(TRANSITIONS) as OrderEventType[]).filter((e) => canTransition(status, e, actor));
}

export const TERMINAL: OrderStatus[] = ["COMPLETED", "REFUNDED", "CANCELLED"];

/** Ordered happy path, for the status timeline. */
export const HAPPY_PATH: OrderStatus[] = ["PENDING_PAYMENT", "PAID", "SHIPPED", "DELIVERED", "COMPLETED"];
