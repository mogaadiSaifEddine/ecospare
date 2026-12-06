import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { MockProvider } from "@/lib/payments/mock";
import { InvalidWebhookError } from "@/lib/payments";
import {
  confirmOrder, createOrder, handlePaymentWebhook, handoverWithCode, markReceived, openDispute, resolveDispute, runEscrowJobs, shipOrder,
} from "@/lib/orders/service";
import { toMillimes } from "@/lib/money";
import { makeListing, makeModel, makeUser, resetDb } from "./helpers";

const BASE = "http://localhost:3000";
const HOUR = 3600_000;

async function pay(orderId: string, status: "succeeded" | "failed" = "succeeded") {
  const p = await prisma.payment.findFirstOrThrow({ where: { orderId, kind: "CHARGE" } });
  const wh = MockProvider.buildWebhook(p.providerRef!, status, toMillimes(p.amountTnd));
  return handlePaymentWebhook("mock", wh.body, wh.headers, new URLSearchParams());
}
const status = async (id: string) => (await prisma.order.findUniqueOrThrow({ where: { id } })).status;
const listingStatus = async (id: string) => (await prisma.listing.findUniqueOrThrow({ where: { id } })).status;

describe("escrow flow", () => {
  let seller: Awaited<ReturnType<typeof makeUser>>, buyer: Awaited<ReturnType<typeof makeUser>>, listingId: string;
  beforeEach(async () => {
    await resetDb();
    seller = await makeUser({ completedSales: 5 });
    buyer = await makeUser();
    const model = await makeModel({ guidePriceTnd: 820 });
    listingId = (await makeListing(seller.id, model.id, { priceTnd: 820 })).id;
  });

  it("card payment → ship → deliver → confirm → payout (net of commission)", async () => {
    const { order, redirectUrl } = await createOrder(buyer, { listingId, delivery: "COURIER", paymentMethod: "CARD", shippingAddress: "1 rue de Marseille, Tunis" }, BASE);
    expect(redirectUrl).toMatch(/^\/pay\/mock\//);
    expect(order.status).toBe("PENDING_PAYMENT");
    expect(order.protectionFeeTnd.toString()).toBe("17.4");
    expect(order.shippingTnd.toString()).toBe("8");
    expect(order.commissionTnd.toString()).toBe("57.4");
    const charge = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
    expect(charge.amountTnd.toString()).toBe("845.4");

    expect((await pay(order.id)).status).toBe("paid");
    expect(await status(order.id)).toBe("PAID");
    expect(await listingStatus(listingId)).toBe("RESERVED");
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: charge.id } })).status).toBe("HELD");

    // Replayed webhook is a no-op.
    expect((await pay(order.id)).status).toBe("duplicate");

    await expect(shipOrder(buyer, order.id, "RP1")).rejects.toThrow(); // buyer can't ship
    await shipOrder(seller, order.id, "RP123456TN");
    await markReceived(buyer, order.id);
    const delivered = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(delivered.status).toBe("DELIVERED");
    expect(delivered.releaseAt!.getTime() - delivered.deliveredAt!.getTime()).toBe(72 * HOUR);

    await confirmOrder(buyer, order.id);
    expect(await status(order.id)).toBe("COMPLETED");
    expect(await listingStatus(listingId)).toBe("SOLD");
    const payout = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id, kind: "PAYOUT" } });
    expect(payout.amountTnd.toString()).toBe("762.6");
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: charge.id } })).status).toBe("RELEASED");
    expect(await prisma.auditLog.count({ where: { action: "payout.released" } })).toBe(1);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: seller.id } })).completedSales).toBe(6);
  });

  it("failed payment cancels the order and keeps the listing active", async () => {
    const { order } = await createOrder(buyer, { listingId, delivery: "MEETUP", paymentMethod: "CARD" }, BASE);
    expect((await pay(order.id, "failed")).status).toBe("failed");
    expect(await status(order.id)).toBe("CANCELLED");
    expect(await listingStatus(listingId)).toBe("ACTIVE");
  });

  it("rejects webhooks with a bad signature", async () => {
    const { order } = await createOrder(buyer, { listingId, delivery: "MEETUP", paymentMethod: "CARD" }, BASE);
    const p = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
    const wh = MockProvider.buildWebhook(p.providerRef!, "succeeded", toMillimes(p.amountTnd));
    const tampered = wh.body.replace("succeeded", "succeeded ");
    await expect(handlePaymentWebhook("mock", tampered, wh.headers, new URLSearchParams())).rejects.toBeInstanceOf(InvalidWebhookError);
    expect(await status(order.id)).toBe("PENDING_PAYMENT");
  });

  it("treats an amount mismatch as a failed payment", async () => {
    const { order } = await createOrder(buyer, { listingId, delivery: "MEETUP", paymentMethod: "CARD" }, BASE);
    const p = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
    const wh = MockProvider.buildWebhook(p.providerRef!, "succeeded", 1000);
    expect((await handlePaymentWebhook("mock", wh.body, wh.headers, new URLSearchParams())).status).toBe("failed");
  });

  it("refunds the second buyer when two pay for the same listing", async () => {
    const buyer2 = await makeUser();
    const a = await createOrder(buyer, { listingId, delivery: "MEETUP", paymentMethod: "CARD" }, BASE);
    const b = await createOrder(buyer2, { listingId, delivery: "MEETUP", paymentMethod: "CARD" }, BASE);
    await pay(a.order.id);
    expect((await pay(b.order.id)).status).toBe("refunded");
    expect(await status(b.order.id)).toBe("CANCELLED");
    expect(await status(a.order.id)).toBe("PAID");
  });

  it("meet-up handover requires the buyer's 4-digit code", async () => {
    const { order } = await createOrder(buyer, { listingId, delivery: "MEETUP", paymentMethod: "WALLET" }, BASE);
    expect(order.handoverCode).toMatch(/^\d{4}$/);
    expect(order.shippingTnd.toString()).toBe("0");
    await pay(order.id);
    const wrong = order.handoverCode === "0000" ? "1111" : "0000";
    await expect(handoverWithCode(seller, order.id, wrong)).rejects.toThrow(/WRONG_CODE/);
    await handoverWithCode(seller, order.id, order.handoverCode!);
    expect(await status(order.id)).toBe("DELIVERED");
  });

  it("cash on delivery: only under 150 TND, confirmed immediately, cash held at delivery", async () => {
    await expect(createOrder(buyer, { listingId, delivery: "COURIER", paymentMethod: "COD", shippingAddress: "Sfax" }, BASE)).rejects.toThrow(/COD_NOT_ALLOWED/);
    const cheap = await makeListing(seller.id, (await makeModel()).id, { priceTnd: 70 });
    const { order } = await createOrder(buyer, { listingId: cheap.id, delivery: "COURIER", paymentMethod: "COD", shippingAddress: "Sfax" }, BASE);
    expect(await status(order.id)).toBe("PAID");
    expect(await listingStatus(cheap.id)).toBe("RESERVED");
    const charge = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
    expect(charge.status).toBe("PENDING");
    await shipOrder(seller, order.id, "RP9");
    await markReceived(buyer, order.id);
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: charge.id } })).status).toBe("HELD");
  });

  it("dispute → refund relists the item; dispute → release pays the seller", async () => {
    const staff = await makeUser({ role: "MODERATOR" });
    const { order } = await createOrder(buyer, { listingId, delivery: "MEETUP", paymentMethod: "CARD" }, BASE);
    await pay(order.id);
    await handoverWithCode(seller, order.id, order.handoverCode!);
    await openDispute(buyer, order.id, "Artefacts à l'écran", []);
    expect(await status(order.id)).toBe("DISPUTED");
    await expect(resolveDispute(buyer, order.id, "REFUND", "")).rejects.toThrow(/FORBIDDEN/);
    await resolveDispute(staff, order.id, "REFUND", "Vidéo concluante", true);
    expect(await status(order.id)).toBe("REFUNDED");
    expect(await listingStatus(listingId)).toBe("ACTIVE");
    const refund = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id, kind: "REFUND" } });
    expect(refund.amountTnd.toString()).toBe("837.4");

    // Second purchase, resolved in the seller's favour.
    const second = await createOrder(buyer, { listingId, delivery: "MEETUP", paymentMethod: "CARD" }, BASE);
    await pay(second.order.id);
    await handoverWithCode(seller, second.order.id, second.order.handoverCode!);
    await openDispute(buyer, second.order.id, "Pas content", []);
    await resolveDispute(staff, second.order.id, "RELEASE", "Pièce conforme");
    expect(await status(second.order.id)).toBe("COMPLETED");
    expect(await listingStatus(listingId)).toBe("SOLD");
    expect(await prisma.payment.count({ where: { orderId: second.order.id, kind: "PAYOUT" } })).toBe(1);
  });

  it("closes disputes after 72 h, auto-releases, and pays new sellers 48 h later", async () => {
    const newbie = await makeUser({ completedSales: 0 });
    const l = await makeListing(newbie.id, (await makeModel()).id, { priceTnd: 300 });
    const { order } = await createOrder(buyer, { listingId: l.id, delivery: "MEETUP", paymentMethod: "CARD" }, BASE);
    await pay(order.id);
    await handoverWithCode(newbie, order.id, order.handoverCode!);
    // Simulate the 72 h window having elapsed.
    await prisma.order.update({ where: { id: order.id }, data: { releaseAt: new Date(Date.now() - 1000) } });
    await expect(openDispute(buyer, order.id, "too late", [])).rejects.toThrow(/DISPUTE_WINDOW_CLOSED/);

    const now = new Date();
    const r = await runEscrowJobs(now);
    expect(r.autoReleased).toBe(1);
    expect(r.paidOut).toBe(0);
    const done = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(done.status).toBe("COMPLETED");
    expect(done.paidOutAt).toBeNull();
    expect(done.payoutAt!.getTime() - done.completedAt!.getTime()).toBe(48 * HOUR);
    expect((await runEscrowJobs(new Date(now.getTime() + 47 * HOUR))).paidOut).toBe(0);
    expect((await runEscrowJobs(new Date(now.getTime() + 49 * HOUR))).paidOut).toBe(1);
    const payout = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id, kind: "PAYOUT" } });
    expect(payout.amountTnd.toString()).toBe("279"); // 300 − 7% (21)
  });

  it("auto-release only after releaseAt", async () => {
    const { order } = await createOrder(buyer, { listingId, delivery: "MEETUP", paymentMethod: "CARD" }, BASE);
    await pay(order.id);
    await handoverWithCode(seller, order.id, order.handoverCode!);
    const releaseAt = (await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).releaseAt!;
    expect((await runEscrowJobs(new Date(releaseAt.getTime() - 1000))).autoReleased).toBe(0);
    const r = await runEscrowJobs(new Date(releaseAt.getTime() + 1000));
    expect(r.autoReleased).toBe(1);
    expect(r.paidOut).toBe(1); // established seller: paid immediately
    expect(await status(order.id)).toBe("COMPLETED");
    expect(await prisma.auditLog.count({ where: { action: "order.auto_released" } })).toBe(1);
  });

  it("cancels abandoned checkouts after 2 hours", async () => {
    const { order } = await createOrder(buyer, { listingId, delivery: "MEETUP", paymentMethod: "CARD" }, BASE);
    expect((await runEscrowJobs(new Date(Date.now() + 3 * HOUR))).cancelledStale).toBe(1);
    expect(await status(order.id)).toBe("CANCELLED");
  });

  it("blocks buying your own listing", async () => {
    await expect(createOrder(seller, { listingId, delivery: "MEETUP", paymentMethod: "CARD" }, BASE)).rejects.toThrow(/OWN_LISTING/);
  });
});
