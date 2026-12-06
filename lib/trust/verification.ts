import type { User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { DomainError } from "@/lib/errors";
import { storage } from "@/lib/storage";
import { isAdmin, isStaff } from "@/lib/auth/roles";

/** Seller submits an ID document (stored privately) for manual verification. */
export async function submitIdVerification(user: User, documentKey: string) {
  if (!documentKey.startsWith("private/id/")) throw new DomainError("VALIDATION");
  if (user.idVerificationStatus === "APPROVED") throw new DomainError("ALREADY_VERIFIED");
  if (user.idDocumentKey && user.idDocumentKey !== documentKey) await storage().delete(user.idDocumentKey).catch(() => {});
  await prisma.user.update({ where: { id: user.id }, data: { idDocumentKey: documentKey, idVerificationStatus: "PENDING" } });
}

export async function reviewIdVerification(staff: User, userId: string, approve: boolean) {
  if (!isStaff(staff)) throw new DomainError("FORBIDDEN");
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.idVerificationStatus !== "PENDING") throw new DomainError("NOT_FOUND");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: approve ? { idVerificationStatus: "APPROVED", verifiedAt: new Date() } : { idVerificationStatus: "REJECTED", verifiedAt: null },
    });
    await audit(tx, { actorId: staff.id, action: approve ? "user.verified" : "user.verification_rejected", entity: "User", entityId: userId });
  });
  // Data minimisation: the document is deleted once reviewed.
  if (user.idDocumentKey) {
    await storage().delete(user.idDocumentKey).catch(() => {});
    await prisma.user.update({ where: { id: userId }, data: { idDocumentKey: null } });
  }
}

export const canViewIdDocument = (u: User) => isStaff(u) || isAdmin(u);

export async function reportListing(user: User, listingId: string, reason: string) {
  const listing = await prisma.listing.findUnique({ where: { id: listingId } });
  if (!listing) throw new DomainError("NOT_FOUND");
  if (listing.sellerId === user.id) throw new DomainError("OWN_LISTING");
  const existing = await prisma.report.findFirst({ where: { listingId, reporterId: user.id, status: "OPEN" } });
  if (existing) return existing;
  const [report] = await prisma.$transaction([
    prisma.report.create({ data: { listingId, reporterId: user.id, reason: reason.trim().slice(0, 500) } }),
    prisma.listing.update({ where: { id: listingId }, data: { flagged: true } }),
  ]);
  return report;
}
