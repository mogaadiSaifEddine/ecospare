import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { makeOffer, respondToOffer } from "@/lib/trust/offers";
import { leaveReview } from "@/lib/trust/reviews";
import { startThread, sendMessage, getThreadForUser } from "@/lib/chat/service";
import { requestPhoneOtp, verifyPhoneOtp, setOtpProvider, normalizePhone } from "@/lib/otp";
import { reviewIdVerification, submitIdVerification, reportListing } from "@/lib/trust/verification";
import { createOrder, confirmOrder, handoverWithCode, handlePaymentWebhook } from "@/lib/orders/service";
import { MockProvider } from "@/lib/payments/mock";
import { toMillimes } from "@/lib/money";
import { setStorageForTests } from "@/lib/storage";
import { makeListing, makeModel, makeUser, resetDb } from "./helpers";

setStorageForTests({ put: async (k) => k, get: async () => null, delete: async () => {} });

async function completedOrder(buyerId: string, sellerId: string, listingId: string) {
  const buyer = await prisma.user.findUniqueOrThrow({ where: { id: buyerId } });
  const seller = await prisma.user.findUniqueOrThrow({ where: { id: sellerId } });
  const { order } = await createOrder(buyer, { listingId, delivery: "MEETUP", paymentMethod: "CARD" }, "http://x");
  const p = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
  const wh = MockProvider.buildWebhook(p.providerRef!, "succeeded", toMillimes(p.amountTnd));
  await handlePaymentWebhook("mock", wh.body, wh.headers, new URLSearchParams());
  await handoverWithCode(seller, order.id, order.handoverCode!);
  await confirmOrder(buyer, order.id);
  return order;
}

describe("trust features", () => {
  let seller: Awaited<ReturnType<typeof makeUser>>, buyer: Awaited<ReturnType<typeof makeUser>>, listingId: string;
  beforeEach(async () => {
    await resetDb();
    seller = await makeUser();
    buyer = await makeUser();
    listingId = (await makeListing(seller.id, (await makeModel()).id, { priceTnd: 800 })).id;
  });

  describe("offers", () => {
    it("validates amounts and replaces the previous offer", async () => {
      await expect(makeOffer(buyer, listingId, 800)).rejects.toThrow(/OFFER_TOO_HIGH/);
      await expect(makeOffer(buyer, listingId, 300)).rejects.toThrow(/OFFER_TOO_LOW/);
      await expect(makeOffer(seller, listingId, 700)).rejects.toThrow(/OWN_LISTING/);
      const first = await makeOffer(buyer, listingId, 700);
      await makeOffer(buyer, listingId, 720);
      expect((await prisma.offer.findUniqueOrThrow({ where: { id: first.id } })).status).toBe("EXPIRED");
    });

    it("accepting one offer declines the others and enables checkout at the offer price", async () => {
      const other = await makeUser();
      const mine = await makeOffer(buyer, listingId, 700);
      const theirs = await makeOffer(other, listingId, 650);
      await expect(respondToOffer(buyer, mine.id, "ACCEPT")).rejects.toThrow(/NOT_FOUND/);
      await respondToOffer(seller, mine.id, "ACCEPT");
      expect((await prisma.offer.findUniqueOrThrow({ where: { id: theirs.id } })).status).toBe("DECLINED");
      await expect(createOrder(other, { listingId, delivery: "MEETUP", paymentMethod: "CARD", offerId: mine.id }, "http://x")).rejects.toThrow(/OFFER_INVALID/);
      const { order } = await createOrder(buyer, { listingId, delivery: "MEETUP", paymentMethod: "CARD", offerId: mine.id }, "http://x");
      expect(order.itemTnd.toString()).toBe("700");
      expect(order.commissionTnd.toString()).toBe("49");
    });
  });

  describe("reviews", () => {
    it("one review per side per completed order, with rating aggregates", async () => {
      const order = await completedOrder(buyer.id, seller.id, listingId);
      await leaveReview(buyer, order.id, 4, "Bien");
      await expect(leaveReview(buyer, order.id, 5, "Encore")).rejects.toThrow(/ALREADY_REVIEWED/);
      await leaveReview(seller, order.id, 5, "Acheteur sérieux");
      const s = await prisma.user.findUniqueOrThrow({ where: { id: seller.id } });
      expect(Number(s.ratingAvg)).toBe(4);
      expect(s.ratingCount).toBe(1);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: buyer.id } })).ratingCount).toBe(1);
      const stranger = await makeUser();
      await expect(leaveReview(stranger, order.id, 1, "")).rejects.toThrow(/NOT_FOUND/);
    });

    it("refuses reviews before completion and out-of-range stars", async () => {
      const { order } = await createOrder(buyer, { listingId, delivery: "MEETUP", paymentMethod: "CARD" }, "http://x");
      await expect(leaveReview(buyer, order.id, 5, "")).rejects.toThrow(/REVIEW_NOT_ALLOWED/);
      await expect(leaveReview(buyer, order.id, 6, "")).rejects.toThrow(/VALIDATION/);
    });
  });

  describe("chat", () => {
    it("masks contact info, flags the message, and restricts access", async () => {
      const thread = await startThread(buyer, listingId, "Bonjour, toujours dispo ?");
      const m = await sendMessage(seller, thread.id, "Oui, appelle-moi au 20 111 222 ou seller@gmail.com");
      expect(m.flagged).toBe(true);
      expect(m.body).not.toMatch(/20 111 222|gmail/);
      const t = await getThreadForUser(buyer, thread.id);
      expect(t!.messages).toHaveLength(2);
      expect(t!.messages[0].flagged).toBe(false);
      expect(await getThreadForUser(await makeUser(), thread.id)).toBeNull();
      expect(await getThreadForUser(await makeUser({ role: "MODERATOR" }), thread.id)).not.toBeNull();
      await expect(sendMessage(await makeUser(), thread.id, "hi")).rejects.toThrow(/NOT_FOUND/);
      await expect(startThread(seller, listingId, "moi-même")).rejects.toThrow(/OWN_LISTING/);
      // Same buyer + listing reuses the thread.
      expect((await startThread(buyer, listingId, "Re")).id).toBe(thread.id);
    });
  });

  describe("verification", () => {
    it("phone OTP flow", async () => {
      const sent: string[] = [];
      setOtpProvider({ send: async (_p, code) => void sent.push(code) });
      expect(normalizePhone("20 111 222")).toBe("+21620111222");
      expect(normalizePhone("12345")).toBeNull();
      await requestPhoneOtp(buyer, "+216 98 765 432");
      await expect(verifyPhoneOtp(buyer, "999999" === sent[0] ? "000001" : "999999")).rejects.toThrow(/OTP_WRONG/);
      await verifyPhoneOtp(buyer, sent[0]);
      const u = await prisma.user.findUniqueOrThrow({ where: { id: buyer.id } });
      expect(u.phone).toBe("+21698765432");
      expect(u.phoneVerifiedAt).not.toBeNull();
    });

    it("ID verification is approved by staff and the document is deleted", async () => {
      await submitIdVerification(seller, "private/id/2026/12/doc.webp");
      const fresh = await prisma.user.findUniqueOrThrow({ where: { id: seller.id } });
      expect(fresh.idVerificationStatus).toBe("PENDING");
      await expect(reviewIdVerification(buyer, seller.id, true)).rejects.toThrow(/FORBIDDEN/);
      const mod = await makeUser({ role: "MODERATOR" });
      await reviewIdVerification(mod, seller.id, true);
      const done = await prisma.user.findUniqueOrThrow({ where: { id: seller.id } });
      expect(done.verifiedAt).not.toBeNull();
      expect(done.idDocumentKey).toBeNull();
      expect(await prisma.auditLog.count({ where: { action: "user.verified" } })).toBe(1);
    });

    it("reporting a listing flags it once", async () => {
      await reportListing(buyer, listingId, "Photos volées");
      await reportListing(buyer, listingId, "Encore");
      expect(await prisma.report.count()).toBe(1);
      expect((await prisma.listing.findUniqueOrThrow({ where: { id: listingId } })).flagged).toBe(true);
    });
  });
});
