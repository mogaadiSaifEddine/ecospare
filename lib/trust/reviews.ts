import type { User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { DomainError } from "@/lib/errors";

/** One review per side per completed order; keeps the target's rating aggregates in sync. */
export async function leaveReview(author: User, orderId: string, stars: number, text: string) {
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new DomainError("VALIDATION");
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || (order.buyerId !== author.id && order.sellerId !== author.id)) throw new DomainError("NOT_FOUND");
  if (order.status !== "COMPLETED") throw new DomainError("REVIEW_NOT_ALLOWED");
  const targetId = order.buyerId === author.id ? order.sellerId : order.buyerId;
  try {
    return await prisma.$transaction(async (tx) => {
      const review = await tx.review.create({ data: { orderId, authorId: author.id, targetId, stars, text: text.trim().slice(0, 1000) } });
      const agg = await tx.review.aggregate({ where: { targetId }, _avg: { stars: true }, _count: true });
      await tx.user.update({ where: { id: targetId }, data: { ratingAvg: agg._avg.stars ?? 0, ratingCount: agg._count } });
      return review;
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw new DomainError("ALREADY_REVIEWED");
    throw e;
  }
}
