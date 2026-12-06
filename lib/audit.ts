import type { Prisma } from "@prisma/client";
import { prisma, type Db } from "./db";

export type AuditAction =
  | "payment.held"
  | "payment.failed"
  | "payout.released"
  | "refund.issued"
  | "order.auto_released"
  | "dispute.resolved"
  | "listing.removed"
  | "listing.tested_revoked"
  | "listing.restored"
  | "message.reviewed"
  | "report.resolved"
  | "user.verified"
  | "user.verification_rejected"
  | "user.role_changed"
  | "user.banned"
  | "catalog.created"
  | "catalog.updated"
  | "settings.fees_updated"
  | "order.force_delivered";

export async function audit(
  db: Db,
  entry: { actorId?: string | null; action: AuditAction; entity: string; entityId: string; data?: Prisma.InputJsonValue },
) {
  await db.auditLog.create({ data: { ...entry, actorId: entry.actorId ?? null } });
}

export { prisma };
