import { randomInt } from "node:crypto";
import type { Delivery, Order, OrderStatus, PaymentMethod, User } from "@prisma/client";
import { prisma, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { DomainError } from "@/lib/errors";
import { codAllowed, quote, toDecimalString, toMillimes } from "@/lib/money";
import { getFees } from "@/lib/settings";
import { providerByName, providerFor, InvalidWebhookError } from "@/lib/payments";
import { isStaff } from "@/lib/auth/roles";
import { IllegalTransitionError, transition, type Actor, type OrderEventType } from "./stateMachine";

const HOUR = 3600_000;

// ───────────────────────── helpers ─────────────────────────

function rethrowIllegal(e: unknown): never {
  if (e instanceof IllegalTransitionError) {
    if (e.reason === "WINDOW_CLOSED") throw new DomainError("DISPUTE_WINDOW_CLOSED");
    if (e.reason === "ACTOR") throw new DomainError("FORBIDDEN");
    throw new DomainError("ILLEGAL_TRANSITION", e.message);
  }
  throw e;
}

export function actorFor(user: Pick<User, "id" | "role">, order: Pick<Order, "buyerId" | "sellerId">): Actor | null {
  if (order.buyerId === user.id) return "BUYER";
  if (order.sellerId === user.id) return "SELLER";
  if (isStaff(user)) return "STAFF";
  return null;
}

async function chargeOf(tx: Tx, orderId: string) {
  return tx.payment.findFirst({ where: { orderId, kind: "CHARGE" }, orderBy: { createdAt: "desc" } });
}

type ApplyOpts = { actorId?: string | null; note?: string; now?: Date; keepChargeStatus?: boolean; extra?: Partial<Order> };

/**
 * Applies a state-machine transition and all its side effects inside a transaction.
 * Uses a conditional update on the current status, so concurrent transitions can't both win.
 */
async function apply(tx: Tx, order: Order, event: OrderEventType, actor: Actor, opts: ApplyOpts = {}) {
  const now = opts.now ?? new Date();
  let fx;
  try {
    fx = transition(order, event, actor, now);
  } catch (e) {
    rethrowIllegal(e);
  }
  const fees = await getFees(tx);
  const data: Record<string, unknown> = { status: fx.to, ...(opts.extra ?? {}) };
  if (fx.stamp) data[fx.stamp] = now;
  if (fx.startReleaseWindow) data.releaseAt = new Date(now.getTime() + fees.releaseHours * HOUR);
  if (fx.schedulePayout) {
    const seller = await tx.user.findUniqueOrThrow({ where: { id: order.sellerId } });
    const isNew = seller.completedSales < fees.newSellerSalesThreshold;
    data.payoutAt = new Date(now.getTime() + (isNew ? fees.newSellerHoldHours * HOUR : 0));
    await tx.user.update({ where: { id: order.sellerId }, data: { completedSales: { increment: 1 } } });
  }

  const updated = await tx.order.updateMany({ where: { id: order.id, status: order.status }, data });
  if (updated.count !== 1) throw new DomainError("ORDER_CHANGED");

  if (fx.listingStatus === "RESERVED") {
    const r = await tx.listing.updateMany({ where: { id: order.listingId, status: "ACTIVE" }, data: { status: "RESERVED" } });
    if (r.count !== 1) throw new DomainError("LISTING_UNAVAILABLE");
  } else if (fx.listingStatus === "SOLD") {
    await tx.listing.update({ where: { id: order.listingId }, data: { status: "SOLD" } });
  } else if (fx.listingStatus === "ACTIVE_IF_RELIST") {
    await tx.listing.update({ where: { id: order.listingId }, data: { status: order.relistOnRefund ? "ACTIVE" : "REMOVED" } });
  }

  if (fx.chargeStatus && !opts.keepChargeStatus) {
    const charge = await chargeOf(tx, order.id);
    if (charge) await tx.payment.update({ where: { id: charge.id }, data: { status: fx.chargeStatus } });
  }

  await tx.orderEvent.create({ data: { orderId: order.id, from: order.status, to: fx.to, actorId: opts.actorId ?? null, note: opts.note } });
  return { ...order, ...data } as Order;
}

async function loadForActor(user: User, orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw new DomainError("NOT_FOUND");
  const actor = actorFor(user, order);
  if (!actor) throw new DomainError("NOT_FOUND");
  return { order, actor };
}

// ───────────────────────── checkout ─────────────────────────

export type CreateOrderInput = {
  listingId: string;
  delivery: Delivery;
  paymentMethod: PaymentMethod;
  shippingAddress?: string;
  offerId?: string;
};

export async function createOrder(buyer: User, input: CreateOrderInput, baseUrl: string) {
  const listing = await prisma.listing.findUnique({ where: { id: input.listingId }, include: { model: true } });
  if (!listing || listing.status !== "ACTIVE") throw new DomainError("LISTING_UNAVAILABLE");
  if (listing.sellerId === buyer.id) throw new DomainError("OWN_LISTING");
  if (input.delivery === "COURIER" && !input.shippingAddress?.trim()) throw new DomainError("ADDRESS_REQUIRED");

  let item = toMillimes(listing.priceTnd);
  let offerId: string | null = null;
  if (input.offerId) {
    const offer = await prisma.offer.findUnique({ where: { id: input.offerId } });
    if (!offer || offer.listingId !== listing.id || offer.buyerId !== buyer.id || offer.status !== "ACCEPTED" || offer.expiresAt < new Date())
      throw new DomainError("OFFER_INVALID");
    item = toMillimes(offer.amountTnd);
    offerId = offer.id;
  }

  const fees = await getFees();
  if (input.paymentMethod === "COD" && !codAllowed(item, input.delivery, fees)) throw new DomainError("COD_NOT_ALLOWED");
  const q = quote(item, input.delivery, fees);
  const provider = providerFor(input.paymentMethod);

  const { order, payment } = await prisma.$transaction(async (tx) => {
    // A buyer retrying checkout replaces their previous unpaid order for this listing.
    const stale = await tx.order.findMany({ where: { listingId: listing.id, buyerId: buyer.id, status: "PENDING_PAYMENT" } });
    for (const s of stale) await apply(tx, s, "CANCEL", "SYSTEM", { note: "replaced by a new checkout" });

    const order = await tx.order.create({
      data: {
        listingId: listing.id,
        buyerId: buyer.id,
        sellerId: listing.sellerId,
        offerId,
        itemTnd: toDecimalString(q.item),
        protectionFeeTnd: toDecimalString(q.protectionFee),
        shippingTnd: toDecimalString(q.shipping),
        commissionTnd: toDecimalString(q.commission),
        delivery: input.delivery,
        paymentMethod: input.paymentMethod,
        shippingAddress: input.delivery === "COURIER" ? input.shippingAddress!.trim() : null,
        handoverCode: input.delivery === "MEETUP" ? String(randomInt(0, 10_000)).padStart(4, "0") : null,
      },
    });
    await tx.orderEvent.create({ data: { orderId: order.id, from: null, to: "PENDING_PAYMENT", actorId: buyer.id } });
    const payment = await tx.payment.create({
      data: { orderId: order.id, kind: "CHARGE", provider: provider.name, amountTnd: toDecimalString(q.total), status: "PENDING" },
    });
    return { order, payment };
  });

  const checkout = await provider.createCheckout({
    paymentId: payment.id,
    orderId: order.id,
    amount: q.total,
    method: input.paymentMethod,
    description: `Ecospare — ${listing.model.brand} ${listing.model.name}`,
    returnUrl: `${baseUrl}/orders/${order.id}`,
    webhookUrl: `${baseUrl}/api/webhooks/payments/${provider.name}`,
    buyer: { name: buyer.name, email: buyer.email, phone: buyer.phone },
  });
  await prisma.payment.update({ where: { id: payment.id }, data: { providerRef: checkout.providerRef } });

  if (input.paymentMethod === "COD") {
    // No online charge: the order is confirmed right away; cash is collected at delivery.
    await prisma.$transaction(async (tx) => {
      const fresh = await tx.order.findUniqueOrThrow({ where: { id: order.id } });
      await apply(tx, fresh, "PAYMENT_SUCCEEDED", "SYSTEM", { keepChargeStatus: true, note: "cash on delivery" });
    });
  }
  return { order, redirectUrl: checkout.redirectUrl };
}

// ───────────────────────── payment webhooks ─────────────────────────

export async function handlePaymentWebhook(providerName: string, rawBody: string, headers: Headers, query: URLSearchParams) {
  const provider = providerByName(providerName);
  const event = await provider.parseWebhook(rawBody, headers, query); // throws InvalidWebhookError
  const payment = await prisma.payment.findUnique({ where: { providerRef: event.providerRef } });
  if (!payment || payment.provider !== provider.name) throw new InvalidWebhookError("UNKNOWN_PAYMENT");
  if (payment.status !== "PENDING") return { status: "duplicate" as const, orderId: payment.orderId };

  const amountOk = event.amount == null || event.amount === toMillimes(payment.amountTnd);
  const raw = JSON.parse(JSON.stringify(event.raw ?? null));

  if (event.status === "succeeded" && amountOk) {
    try {
      await prisma.$transaction(async (tx) => {
        const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId } });
        await tx.payment.update({ where: { id: payment.id }, data: { rawWebhook: raw } });
        await apply(tx, order, "PAYMENT_SUCCEEDED", "SYSTEM", { note: `payment ${event.providerRef}` });
        await audit(tx, { action: "payment.held", entity: "Payment", entityId: payment.id, data: { orderId: order.id, amount: payment.amountTnd.toString() } });
      });
      return { status: "paid" as const, orderId: payment.orderId };
    } catch (e) {
      if (!(e instanceof DomainError && e.code === "LISTING_UNAVAILABLE")) throw e;
      // Someone else paid first: cancel this order and refund the buyer.
      await prisma.$transaction(async (tx) => {
        const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId } });
        await tx.payment.update({ where: { id: payment.id }, data: { status: "REFUNDED", rawWebhook: raw } });
        await apply(tx, order, "CANCEL", "SYSTEM", { note: "listing already sold", keepChargeStatus: true });
        await audit(tx, { action: "refund.issued", entity: "Payment", entityId: payment.id, data: { reason: "listing_unavailable" } });
      });
      await provider.refund(event.providerRef, toMillimes(payment.amountTnd));
      return { status: "refunded" as const, orderId: payment.orderId };
    }
  }

  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId } });
    await tx.payment.update({ where: { id: payment.id }, data: { rawWebhook: raw } });
    await apply(tx, order, "PAYMENT_FAILED", "SYSTEM", { note: amountOk ? "payment failed" : "amount mismatch" });
    await audit(tx, { action: "payment.failed", entity: "Payment", entityId: payment.id, data: { amountOk } });
  });
  return { status: "failed" as const, orderId: payment.orderId };
}

// ───────────────────────── fulfilment ─────────────────────────

export async function cancelOrder(user: User, orderId: string) {
  const { order, actor } = await loadForActor(user, orderId);
  await prisma.$transaction((tx) => apply(tx, order, "CANCEL", actor, { actorId: user.id }));
}

export async function shipOrder(user: User, orderId: string, trackingNumber: string) {
  const { order, actor } = await loadForActor(user, orderId);
  if (order.delivery !== "COURIER") throw new DomainError("WRONG_DELIVERY");
  await prisma.$transaction((tx) => apply(tx, order, "SHIP", actor, { actorId: user.id, extra: { trackingNumber }, note: trackingNumber }));
}

/** Marks the COD payment as collected when the parcel is delivered. */
async function collectCodIfAny(tx: Tx, order: Order) {
  if (order.paymentMethod !== "COD") return;
  const charge = await chargeOf(tx, order.id);
  if (charge?.status === "PENDING") {
    await tx.payment.update({ where: { id: charge.id }, data: { status: "HELD" } });
    await audit(tx, { action: "payment.held", entity: "Payment", entityId: charge.id, data: { cod: true } });
  }
}

/** Courier delivery confirmed by the buyer ("I received it"). */
export async function markReceived(user: User, orderId: string) {
  const { order, actor } = await loadForActor(user, orderId);
  if (actor !== "BUYER" || order.delivery !== "COURIER") throw new DomainError("FORBIDDEN");
  await prisma.$transaction(async (tx) => {
    await apply(tx, order, "DELIVER", "BUYER", { actorId: user.id });
    await collectCodIfAny(tx, order);
  });
}

/** Courier webhook / staff: mark a shipped order delivered. */
export async function markDeliveredBySystem(orderId: string, actor: "SYSTEM" | "STAFF", actorId?: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw new DomainError("NOT_FOUND");
  await prisma.$transaction(async (tx) => {
    await apply(tx, order, "DELIVER", actor, { actorId, note: actor === "SYSTEM" ? "courier" : "forced by staff" });
    await collectCodIfAny(tx, order);
    if (actor === "STAFF") await audit(tx, { actorId, action: "order.force_delivered", entity: "Order", entityId: order.id });
  });
}

/** Meet-up: the seller enters the 4-digit code shown to the buyer; this hands the item over. */
export async function handoverWithCode(user: User, orderId: string, code: string) {
  const { order, actor } = await loadForActor(user, orderId);
  if (actor !== "SELLER" || order.delivery !== "MEETUP") throw new DomainError("FORBIDDEN");
  if (!order.handoverCode || code.trim() !== order.handoverCode) throw new DomainError("WRONG_CODE");
  await prisma.$transaction(async (tx) => {
    const shipped = await apply(tx, order, "SHIP", "SELLER", { actorId: user.id, note: "meet-up" });
    await apply(tx, shipped, "DELIVER", "SELLER", { actorId: user.id, note: "handover code verified" });
  });
}

export async function confirmOrder(user: User, orderId: string) {
  const { order, actor } = await loadForActor(user, orderId);
  await prisma.$transaction((tx) => apply(tx, order, "CONFIRM", actor, { actorId: user.id }));
  await releasePayout(orderId);
}

// ───────────────────────── disputes ─────────────────────────

export async function openDispute(user: User, orderId: string, reason: string, evidence: string[]) {
  const { order, actor } = await loadForActor(user, orderId);
  await prisma.$transaction(async (tx) => {
    await apply(tx, order, "OPEN_DISPUTE", actor, { actorId: user.id, note: reason.slice(0, 200) });
    await tx.dispute.create({ data: { orderId, reason, evidence } });
  });
}

export async function resolveDispute(staff: User, orderId: string, decision: "REFUND" | "RELEASE", notes: string, relist = true) {
  if (!isStaff(staff)) throw new DomainError("FORBIDDEN");
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { dispute: true } });
  if (!order || !order.dispute) throw new DomainError("NOT_FOUND");
  await prisma.$transaction(async (tx) => {
    if (decision === "REFUND") {
      await tx.order.update({ where: { id: orderId }, data: { relistOnRefund: relist } });
      await apply(tx, { ...order, relistOnRefund: relist }, "RESOLVE_REFUND", "STAFF", { actorId: staff.id, note: notes });
    } else {
      await apply(tx, order, "RESOLVE_RELEASE", "STAFF", { actorId: staff.id, note: notes });
    }
    await tx.dispute.update({ where: { orderId }, data: { decision, notes, resolvedById: staff.id, resolvedAt: new Date() } });
    await audit(tx, { actorId: staff.id, action: "dispute.resolved", entity: "Order", entityId: orderId, data: { decision, relist } });
  });
  if (decision === "REFUND") await issueRefund(orderId, staff.id);
  else await releasePayout(orderId);
}

async function issueRefund(orderId: string, actorId: string | null) {
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  const charge = await prisma.payment.findFirst({ where: { orderId, kind: "CHARGE" }, orderBy: { createdAt: "desc" } });
  if (!charge) return;
  // The buyer gets back everything they paid (item + protection fee + shipping).
  const amount = toMillimes(charge.amountTnd);
  const res = await providerByName(charge.provider).refund(charge.providerRef ?? charge.id, amount);
  await prisma.$transaction(async (tx) => {
    const refund = await tx.payment.create({
      data: { orderId, kind: "REFUND", provider: charge.provider, providerRef: res.ref, amountTnd: charge.amountTnd, status: "REFUNDED" },
    });
    await audit(tx, { actorId, action: "refund.issued", entity: "Payment", entityId: refund.id, data: { orderId: order.id, amount: charge.amountTnd.toString() } });
  });
}

// ───────────────────────── payouts & scheduled jobs ─────────────────────────

/** Pays the seller once the order is completed and payoutAt has passed. Idempotent. */
export async function releasePayout(orderId: string, now = new Date()) {
  const claimed = await prisma.order.updateMany({
    where: { id: orderId, status: "COMPLETED", paidOutAt: null, payoutAt: { lte: now } },
    data: { paidOutAt: now },
  });
  if (claimed.count !== 1) return false;
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  const charge = await prisma.payment.findFirst({ where: { orderId, kind: "CHARGE" }, orderBy: { createdAt: "desc" } });
  const net = toMillimes(order.itemTnd) - toMillimes(order.commissionTnd);
  try {
    const res = await providerByName(charge?.provider ?? "mock").payout({ orderId, sellerId: order.sellerId, amount: net });
    await prisma.$transaction(async (tx) => {
      const payout = await tx.payment.create({
        data: { orderId, kind: "PAYOUT", provider: charge?.provider ?? "mock", providerRef: res.ref, amountTnd: toDecimalString(net), status: "RELEASED" },
      });
      if (charge) await tx.payment.update({ where: { id: charge.id }, data: { status: "RELEASED" } });
      await audit(tx, { action: "payout.released", entity: "Payment", entityId: payout.id, data: { orderId, sellerId: order.sellerId, amount: toDecimalString(net) } });
    });
    return true;
  } catch (e) {
    await prisma.order.update({ where: { id: orderId }, data: { paidOutAt: null } });
    throw e;
  }
}

export async function runEscrowJobs(now = new Date()) {
  const result = { autoReleased: 0, paidOut: 0, cancelledStale: 0, errors: 0 };

  const due = await prisma.order.findMany({ where: { status: "DELIVERED", releaseAt: { lte: now } }, take: 200 });
  for (const order of due) {
    try {
      await prisma.$transaction(async (tx) => {
        await apply(tx, order, "AUTO_RELEASE", "SYSTEM", { now, note: "72 h elapsed" });
        await audit(tx, { action: "order.auto_released", entity: "Order", entityId: order.id });
      });
      result.autoReleased++;
    } catch (e) {
      if (!(e instanceof DomainError && e.code === "ORDER_CHANGED")) {
        result.errors++;
        console.error("[cron] auto-release failed", order.id, e);
      }
    }
  }

  const payouts = await prisma.order.findMany({ where: { status: "COMPLETED", paidOutAt: null, payoutAt: { lte: now } }, select: { id: true }, take: 200 });
  for (const o of payouts) {
    try {
      if (await releasePayout(o.id, now)) result.paidOut++;
    } catch (e) {
      result.errors++;
      console.error("[cron] payout failed", o.id, e);
    }
  }

  // Abandoned checkouts: cancel unpaid orders after 2 hours.
  const stale = await prisma.order.findMany({ where: { status: "PENDING_PAYMENT", createdAt: { lte: new Date(now.getTime() - 2 * HOUR) } }, take: 200 });
  for (const order of stale) {
    try {
      await prisma.$transaction(async (tx) => {
        await apply(tx, order, "CANCEL", "SYSTEM", { now, note: "checkout abandoned" });
        const charge = await chargeOf(tx, order.id);
        if (charge?.status === "PENDING") await tx.payment.update({ where: { id: charge.id }, data: { status: "FAILED" } });
      });
      result.cancelledStale++;
    } catch {
      /* changed concurrently (e.g. just paid) */
    }
  }
  return result;
}

export const ORDER_STATUSES_OPEN: OrderStatus[] = ["PENDING_PAYMENT", "PAID", "SHIPPED", "DELIVERED", "DISPUTED"];
