"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionUser } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rateLimit";
import { baseUrl } from "@/lib/url";
import { fieldErrors } from "@/lib/validation/listing";
import { checkoutSchema, handoverCodeSchema, trackingSchema } from "@/lib/validation/order";
import { cancelOrder, confirmOrder, createOrder, handoverWithCode, markReceived, shipOrder } from "@/lib/orders/service";
import { DomainError, toActionError, type ActionResult } from "@/lib/errors";

export type CheckoutState = { error?: string; fields?: Record<string, string> } | undefined;

export async function checkoutAction(_: CheckoutState, formData: FormData): Promise<CheckoutState> {
  let redirectUrl: string;
  try {
    const user = await actionUser();
    await enforceRateLimit(`checkout:${user.id}`, 20, 60 * 60);
    const parsed = checkoutSchema.safeParse(Object.fromEntries([...formData.entries()].filter(([, v]) => v !== "")));
    if (!parsed.success) return { error: "VALIDATION", fields: fieldErrors(parsed.error) };
    const { phone, shippingAddress, ...rest } = parsed.data;
    const address = rest.delivery === "COURIER" ? `${shippingAddress}\nTél : ${phone}` : undefined;
    const res = await createOrder(user, { ...rest, shippingAddress: address }, await baseUrl());
    redirectUrl = res.redirectUrl;
  } catch (e) {
    return toActionError(e);
  }
  redirect(redirectUrl);
}

async function run(orderId: string, fn: () => Promise<unknown>): Promise<ActionResult> {
  try {
    await fn();
    revalidatePath(`/orders/${orderId}`);
    revalidatePath("/orders");
    return { ok: true };
  } catch (e) {
    return toActionError(e);
  }
}

export async function shipAction(orderId: string, tracking: string) {
  const user = await actionUser().catch(() => null);
  if (!user) return toActionError(new Error("UNAUTHORIZED"));
  const t = trackingSchema.safeParse(tracking);
  if (!t.success) return { ok: false as const, error: "VALIDATION", fields: { tracking: "tracking" } };
  return run(orderId, () => shipOrder(user, orderId, t.data.toUpperCase()));
}

export async function handoverAction(orderId: string, code: string) {
  const user = await actionUser().catch(() => null);
  if (!user) return toActionError(new Error("UNAUTHORIZED"));
  const c = handoverCodeSchema.safeParse(code);
  if (!c.success) return { ok: false as const, error: "WRONG_CODE" };
  return run(orderId, async () => {
    await enforceRateLimit(`handover:${orderId}`, 5, 60 * 60); // brute-force protection on 4-digit codes
    await handoverWithCode(user, orderId, c.data);
  });
}

export async function receivedAction(orderId: string) {
  const user = await actionUser().catch(() => null);
  if (!user) return toActionError(new Error("UNAUTHORIZED"));
  return run(orderId, () => markReceived(user, orderId));
}

export async function confirmAction(orderId: string) {
  const user = await actionUser().catch(() => null);
  if (!user) return toActionError(new Error("UNAUTHORIZED"));
  return run(orderId, () => confirmOrder(user, orderId));
}

export async function cancelAction(orderId: string) {
  const user = await actionUser().catch(() => null);
  if (!user) return toActionError(new Error("UNAUTHORIZED"));
  return run(orderId, () => cancelOrder(user, orderId));
}

export async function resumePaymentAction(orderId: string) {
  // Mock/Konnect checkout sessions are short-lived: send the buyer back to the provider page we stored.
  const { prisma } = await import("@/lib/db");
  const user = await actionUser();
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { payments: { where: { kind: "CHARGE" }, orderBy: { createdAt: "desc" }, take: 1 } } });
  if (!order || order.buyerId !== user.id || order.status !== "PENDING_PAYMENT") throw new DomainError("NOT_FOUND");
  const p = order.payments[0];
  redirect(p.provider === "mock" ? `/pay/mock/${p.id}` : `/checkout/${order.listingId}`);
}
