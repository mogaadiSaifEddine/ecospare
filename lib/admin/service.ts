import type { Category, Prisma, Role, User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { DomainError } from "@/lib/errors";
import { isAdmin, isStaff } from "@/lib/auth/roles";
import { buildSearchText } from "@/lib/catalog";
import type { FeeSettings } from "@/lib/fees";
import { saveFees } from "@/lib/settings";
import { toDecimalString, toMillimes } from "@/lib/money";

function requireStaff(u: User) {
  if (!isStaff(u)) throw new DomainError("FORBIDDEN");
}
function requireAdmin(u: User) {
  if (!isAdmin(u)) throw new DomainError("FORBIDDEN");
}

// ── Moderation
export async function reviewMessage(staff: User, messageId: string) {
  requireStaff(staff);
  await prisma.$transaction(async (tx) => {
    await tx.message.update({ where: { id: messageId }, data: { reviewedAt: new Date() } });
    await audit(tx, { actorId: staff.id, action: "message.reviewed", entity: "Message", entityId: messageId });
  });
}

export async function moderateListing(staff: User, listingId: string, action: "REMOVE" | "REVOKE_TESTED" | "RESTORE_TESTED" | "DISMISS", note = "") {
  requireStaff(staff);
  const listing = await prisma.listing.findUnique({ where: { id: listingId } });
  if (!listing) throw new DomainError("NOT_FOUND");
  await prisma.$transaction(async (tx) => {
    if (action === "REMOVE") {
      if (!["DRAFT", "ACTIVE"].includes(listing.status)) throw new DomainError("LISTING_LOCKED");
      await tx.listing.update({ where: { id: listingId }, data: { status: "REMOVED", flagged: false } });
      await audit(tx, { actorId: staff.id, action: "listing.removed", entity: "Listing", entityId: listingId, data: { note } });
    } else if (action === "REVOKE_TESTED") {
      await tx.listing.update({ where: { id: listingId }, data: { tested: false, testedRevokedAt: new Date(), testedRevokedBy: staff.id } });
      await audit(tx, { actorId: staff.id, action: "listing.tested_revoked", entity: "Listing", entityId: listingId, data: { note } });
    } else if (action === "RESTORE_TESTED") {
      const evidence = (listing.evidence as { label: string; value: string }[]) ?? [];
      await tx.listing.update({ where: { id: listingId }, data: { tested: evidence.length > 0, testedRevokedAt: null, testedRevokedBy: null } });
      await audit(tx, { actorId: staff.id, action: "listing.restored", entity: "Listing", entityId: listingId });
    }
    const status = action === "DISMISS" ? "DISMISSED" : "RESOLVED";
    const r = await tx.report.updateMany({ where: { listingId, status: "OPEN" }, data: { status } });
    if (r.count) {
      await tx.listing.update({ where: { id: listingId }, data: { flagged: false } });
      await audit(tx, { actorId: staff.id, action: "report.resolved", entity: "Listing", entityId: listingId, data: { action, reports: r.count } });
    }
  });
}

// ── Users
export async function setUserRole(admin: User, userId: string, role: Role) {
  requireAdmin(admin);
  if (userId === admin.id) throw new DomainError("CANNOT_CHANGE_SELF");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { role } });
    await audit(tx, { actorId: admin.id, action: "user.role_changed", entity: "User", entityId: userId, data: { role } });
  });
}

export async function setBanned(admin: User, userId: string, banned: boolean) {
  requireAdmin(admin);
  if (userId === admin.id) throw new DomainError("CANNOT_CHANGE_SELF");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { bannedAt: banned ? new Date() : null } });
    if (banned) await tx.listing.updateMany({ where: { sellerId: userId, status: { in: ["ACTIVE", "DRAFT"] } }, data: { status: "REMOVED" } });
    await tx.session.deleteMany({ where: { userId } });
    await audit(tx, { actorId: admin.id, action: "user.banned", entity: "User", entityId: userId, data: { banned } });
  });
}

// ── Catalog
export type CatalogInput = { category: Category; brand: string; name: string; guidePriceTnd: number; specs: Record<string, string | number | boolean> };

export async function upsertCatalogModel(admin: User, id: string | null, input: CatalogInput) {
  requireAdmin(admin);
  const data = { ...input, guidePriceTnd: toDecimalString(toMillimes(input.guidePriceTnd)), specs: input.specs as Prisma.InputJsonValue };
  try {
    return await prisma.$transaction(async (tx) => {
      const model = id ? await tx.catalogModel.update({ where: { id }, data }) : await tx.catalogModel.create({ data });
      if (id) {
        // Keep listing search text in sync with renamed models.
        const listings = await tx.listing.findMany({ where: { modelId: id }, select: { id: true, description: true, usage: true, city: true } });
        for (const l of listings) await tx.listing.update({ where: { id: l.id }, data: { searchText: buildSearchText({ ...model, ...l }) } });
      }
      await audit(tx, { actorId: admin.id, action: id ? "catalog.updated" : "catalog.created", entity: "CatalogModel", entityId: model.id, data: { ...input } });
      return model;
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw new DomainError("CATALOG_DUPLICATE");
    throw e;
  }
}

// ── Fees
export async function updateFees(admin: User, fees: FeeSettings) {
  requireAdmin(admin);
  await prisma.$transaction(async (tx) => {
    await saveFees(fees, tx);
    await audit(tx, { actorId: admin.id, action: "settings.fees_updated", entity: "Setting", entityId: "fees", data: fees });
  });
}

// ── Stats
export async function getStats(now = new Date()) {
  const since30 = new Date(now.getTime() - 30 * 24 * 3600_000);
  const [completedAll, completed30, byStatus, disputes, deliveredOrLater, activeListings, users, openDisputes, flaggedMessages, openReports, pendingIds] = await Promise.all([
    prisma.order.aggregate({ where: { status: "COMPLETED" }, _sum: { itemTnd: true, commissionTnd: true, protectionFeeTnd: true }, _count: true }),
    prisma.order.aggregate({ where: { status: "COMPLETED", completedAt: { gte: since30 } }, _sum: { itemTnd: true }, _count: true }),
    prisma.order.groupBy({ by: ["status"], _count: true }),
    prisma.dispute.count(),
    prisma.order.count({ where: { deliveredAt: { not: null } } }),
    prisma.listing.count({ where: { status: "ACTIVE" } }),
    prisma.user.count(),
    prisma.dispute.count({ where: { decision: null } }),
    prisma.message.count({ where: { flagged: true, reviewedAt: null } }),
    prisma.report.count({ where: { status: "OPEN" } }),
    prisma.user.count({ where: { idVerificationStatus: "PENDING" } }),
  ]);
  return {
    gmvAll: Number(completedAll._sum.itemTnd ?? 0),
    gmv30: Number(completed30._sum.itemTnd ?? 0),
    revenueAll: Number(completedAll._sum.commissionTnd ?? 0) + Number(completedAll._sum.protectionFeeTnd ?? 0),
    completedOrders: completedAll._count,
    completed30: completed30._count,
    ordersByStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count])) as Record<string, number>,
    totalOrders: byStatus.reduce((a, s) => a + s._count, 0),
    disputeRate: deliveredOrLater ? disputes / deliveredOrLater : 0,
    disputes,
    activeListings,
    users,
    queues: { openDisputes, flaggedMessages, openReports, pendingIds },
  };
}
