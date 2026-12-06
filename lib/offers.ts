import { prisma } from "./db";

/** Marks pending/accepted offers past their expiry as EXPIRED. */
export async function expireOffers(now = new Date()) {
  const r = await prisma.offer.updateMany({ where: { status: { in: ["PENDING", "ACCEPTED"] }, expiresAt: { lte: now } }, data: { status: "EXPIRED" } });
  return r.count;
}
