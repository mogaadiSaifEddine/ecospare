"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { actionUser } from "@/lib/auth/session";
import { toActionError, type ActionResult } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rateLimit";
import { prisma } from "@/lib/db";
import { CITIES } from "@/lib/catalog";
import { startThread, sendMessage } from "@/lib/chat/service";
import { makeOffer, respondToOffer } from "@/lib/trust/offers";
import { leaveReview } from "@/lib/trust/reviews";
import { reportListing, submitIdVerification } from "@/lib/trust/verification";
import { requestPhoneOtp, verifyPhoneOtp } from "@/lib/otp";
import { openDispute } from "@/lib/orders/service";
import { storeImage, UploadError } from "@/lib/storage";

async function guard<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof UploadError) return { ok: false, error: `UPLOAD_${e.message}` };
    return toActionError(e);
  }
}

const id = z.string().min(1).max(40);
const messageBody = z.string().trim().min(1, { error: "EMPTY_MESSAGE" }).max(1000, { error: "MESSAGE_TOO_LONG" });

// ── Chat
export async function startThreadAction(listingId: string, body: string) {
  const r = await guard(async () => {
    const user = await actionUser();
    const b = messageBody.parse(body);
    return (await startThread(user, id.parse(listingId), b)).id;
  });
  if (r.ok) redirect(`/messages/${r.data}`);
  return r;
}

export async function sendMessageAction(threadId: string, body: string) {
  return guard(async () => {
    const user = await actionUser();
    const parsed = messageBody.safeParse(body);
    if (!parsed.success) throw new (await import("@/lib/errors")).DomainError(parsed.error.issues[0].message);
    const m = await sendMessage(user, id.parse(threadId), parsed.data);
    revalidatePath(`/messages/${threadId}`);
    return { flagged: m.flagged };
  });
}

// ── Offers
export async function makeOfferAction(listingId: string, amount: string) {
  return guard(async () => {
    const user = await actionUser();
    const n = z.coerce.number().positive().max(100_000).parse(amount.replace(",", "."));
    await makeOffer(user, id.parse(listingId), n);
    revalidatePath(`/listing/${listingId}`);
  });
}

export async function respondOfferAction(offerId: string, decision: "ACCEPT" | "DECLINE") {
  return guard(async () => {
    const user = await actionUser();
    const offer = await respondToOffer(user, id.parse(offerId), z.enum(["ACCEPT", "DECLINE"]).parse(decision));
    revalidatePath(`/listing/${offer.listingId}`);
  });
}

// ── Reviews & disputes
export async function reviewAction(orderId: string, stars: number, text: string) {
  return guard(async () => {
    const user = await actionUser();
    await leaveReview(user, id.parse(orderId), z.number().int().min(1).max(5).parse(stars), z.string().max(1000).parse(text));
    revalidatePath(`/orders/${orderId}`);
  });
}

export async function disputeAction(orderId: string, formData: FormData) {
  return guard(async () => {
    const user = await actionUser();
    const reason = z.string().trim().min(10, { error: "reason" }).max(2000).safeParse(formData.get("reason"));
    if (!reason.success) throw new (await import("@/lib/errors")).DomainError("DISPUTE_REASON");
    const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 4);
    await enforceRateLimit(`dispute:${user.id}`, 5, 24 * 3600);
    const evidence = await Promise.all(files.map((f) => storeImage(f, "disputes")));
    const category = z.enum(["NOT_WORKING", "NOT_AS_DESCRIBED", "DAMAGED", "NOT_RECEIVED", "OTHER"]).catch("OTHER").parse(formData.get("category"));
    await openDispute(user, id.parse(orderId), `[${category}] ${reason.data}`, evidence);
    revalidatePath(`/orders/${orderId}`);
  });
}

export async function reportListingAction(listingId: string, reason: string) {
  return guard(async () => {
    const user = await actionUser();
    await enforceRateLimit(`report:${user.id}`, 10, 24 * 3600);
    await reportListing(user, id.parse(listingId), z.string().trim().min(3).max(500).parse(reason));
  });
}

// ── Account
export async function updateProfileAction(formData: FormData) {
  return guard(async () => {
    const user = await actionUser();
    const data = z
      .object({ name: z.string().trim().min(2, { error: "name" }).max(60), city: z.enum(CITIES, { error: "city" }) })
      .parse({ name: formData.get("name"), city: formData.get("city") });
    await prisma.user.update({ where: { id: user.id }, data });
    revalidatePath("/account");
  });
}

export async function requestOtpAction(phone: string) {
  return guard(async () => {
    const user = await actionUser();
    return await requestPhoneOtp(user, z.string().max(20).parse(phone));
  });
}

export async function verifyOtpAction(code: string) {
  return guard(async () => {
    const user = await actionUser();
    await verifyPhoneOtp(user, z.string().regex(/^\d{6}$/).parse(code.trim()));
    revalidatePath("/account");
  });
}

export async function submitIdAction(formData: FormData) {
  return guard(async () => {
    const user = await actionUser();
    await enforceRateLimit(`idv:${user.id}`, 5, 24 * 3600);
    const file = formData.get("document");
    if (!(file instanceof File)) throw new UploadError("EMPTY");
    const key = await storeImage(file, "private/id");
    // LocalDiskAdapter returns a URL; we persist the storage key.
    await submitIdVerification(user, key.replace(/^\/api\/files\//, ""));
    revalidatePath("/account");
  });
}
