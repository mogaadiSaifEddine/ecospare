import type { User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { actorFor } from "./service";

export async function orderForUser(user: User, id: string) {
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      listing: { include: { model: true } },
      buyer: { select: { id: true, name: true, city: true } },
      seller: { select: { id: true, name: true, city: true, completedSales: true } },
      payments: { orderBy: { createdAt: "asc" } },
      events: { orderBy: { createdAt: "asc" } },
      dispute: true,
      reviews: true,
    },
  });
  if (!order) return null;
  const actor = actorFor(user, order);
  if (!actor) return null;
  return { order, actor };
}

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof orderForUser>>>["order"];

export async function ordersForUser(userId: string, role: "buyer" | "seller") {
  return prisma.order.findMany({
    where: role === "buyer" ? { buyerId: userId } : { sellerId: userId },
    include: { listing: { include: { model: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}
