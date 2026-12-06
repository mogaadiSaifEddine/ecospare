import type { User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rateLimit";
import { toDecimalString, toMillimes } from "@/lib/money";

const HOUR = 3600_000;
export const OFFER_TTL_HOURS = 48;
export const ACCEPTED_TTL_HOURS = 24;
export const MIN_OFFER_RATIO = 0.5;

export async function makeOffer(buyer: User, listingId: string, amountTnd: number) {
  const listing = await prisma.listing.findUnique({ where: { id: listingId } });
  if (!listing || listing.status !== "ACTIVE") throw new DomainError("LISTING_UNAVAILABLE");
  if (listing.sellerId === buyer.id) throw new DomainError("OWN_LISTING");
  const amount = toMillimes(amountTnd);
  const price = toMillimes(listing.priceTnd);
  if (amount >= price) throw new DomainError("OFFER_TOO_HIGH");
  if (amount < price * MIN_OFFER_RATIO) throw new DomainError("OFFER_TOO_LOW");
  await enforceRateLimit(`offer:${buyer.id}`, 20, 24 * 3600);
  return prisma.$transaction(async (tx) => {
    // One live offer per buyer per listing: a new one replaces the previous.
    await tx.offer.updateMany({ where: { listingId, buyerId: buyer.id, status: "PENDING" }, data: { status: "EXPIRED" } });
    return tx.offer.create({
      data: { listingId, buyerId: buyer.id, amountTnd: toDecimalString(amount), expiresAt: new Date(Date.now() + OFFER_TTL_HOURS * HOUR) },
    });
  });
}

export async function respondToOffer(seller: User, offerId: string, decision: "ACCEPT" | "DECLINE") {
  const offer = await prisma.offer.findUnique({ where: { id: offerId }, include: { listing: true } });
  if (!offer || offer.listing.sellerId !== seller.id) throw new DomainError("NOT_FOUND");
  if (offer.status !== "PENDING" || offer.expiresAt < new Date()) throw new DomainError("OFFER_INVALID");
  if (decision === "DECLINE") return prisma.offer.update({ where: { id: offerId }, data: { status: "DECLINED" } });
  if (offer.listing.status !== "ACTIVE") throw new DomainError("LISTING_UNAVAILABLE");
  return prisma.$transaction(async (tx) => {
    await tx.offer.updateMany({ where: { listingId: offer.listingId, status: "PENDING", id: { not: offerId } }, data: { status: "DECLINED" } });
    return tx.offer.update({ where: { id: offerId }, data: { status: "ACCEPTED", expiresAt: new Date(Date.now() + ACCEPTED_TTL_HOURS * HOUR) } });
  });
}

export async function offersForListing(listingId: string) {
  return prisma.offer.findMany({
    where: { listingId, status: { in: ["PENDING", "ACCEPTED"] }, expiresAt: { gt: new Date() } },
    include: { buyer: { select: { id: true, name: true, ratingAvg: true, ratingCount: true } } },
    orderBy: { amountTnd: "desc" },
  });
}

export async function myOfferForListing(buyerId: string, listingId: string) {
  return prisma.offer.findFirst({ where: { listingId, buyerId }, orderBy: { createdAt: "desc" } });
}
