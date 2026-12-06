import { prisma } from "@/lib/db";

export const listingCardInclude = {
  model: { select: { id: true, brand: true, name: true, category: true, guidePriceTnd: true } },
  seller: { select: { id: true, name: true, verifiedAt: true, ratingAvg: true, ratingCount: true } },
} as const;

export async function listingsByIds(ids: string[]) {
  if (!ids.length) return [];
  const rows = await prisma.listing.findMany({ where: { id: { in: ids } }, include: listingCardInclude });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => Boolean(r));
}

export async function latestListings(take = 8) {
  return prisma.listing.findMany({
    where: { status: "ACTIVE" },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take,
    include: listingCardInclude,
  });
}

export type ListingCardData = Awaited<ReturnType<typeof latestListings>>[number];

export async function listingDetail(id: string) {
  return prisma.listing.findUnique({
    where: { id },
    include: {
      model: true,
      seller: {
        select: { id: true, name: true, city: true, verifiedAt: true, phoneVerifiedAt: true, ratingAvg: true, ratingCount: true, completedSales: true, createdAt: true },
      },
    },
  });
}
