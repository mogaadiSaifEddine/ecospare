import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { ListingSearchParams, ListingSearchResult, SearchService } from "./types";

/** "RTX 306 ddr4-3200" → "rtx:* & 306:* & ddr4:* & 3200:*" (safe: only [a-z0-9] tokens). */
export function toPrefixTsQuery(q: string): string | null {
  const tokens = q
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .slice(0, 8);
  return tokens.length ? tokens.map((t) => `${t}:*`).join(" & ") : null;
}

export class PostgresSearchService implements SearchService {
  async searchListings(p: ListingSearchParams): Promise<ListingSearchResult> {
    const pageSize = Math.min(Math.max(p.pageSize ?? 12, 1), 48);
    const page = Math.max(p.page ?? 1, 1);
    const where: Prisma.Sql[] = [Prisma.sql`l."status" = 'ACTIVE'`];
    const tsq = p.q ? toPrefixTsQuery(p.q) : null;
    if (tsq) where.push(Prisma.sql`to_tsvector('simple', l."searchText") @@ to_tsquery('simple', ${tsq})`);
    if (p.category) where.push(Prisma.sql`m."category" = ${p.category}::"Category"`);
    if (p.brand) where.push(Prisma.sql`lower(m."brand") = lower(${p.brand})`);
    if (p.conditions?.length)
      where.push(Prisma.sql`l."condition" IN (${Prisma.join(p.conditions.map((c) => Prisma.sql`${c}::"Condition"`))})`);
    if (p.city) where.push(Prisma.sql`l."city" = ${p.city}`);
    if (p.minPrice != null) where.push(Prisma.sql`l."priceTnd" >= ${p.minPrice}`);
    if (p.maxPrice != null) where.push(Prisma.sql`l."priceTnd" <= ${p.maxPrice}`);
    if (p.testedOnly) where.push(Prisma.sql`l."tested" = true`);

    const order =
      p.sort === "price_asc"
        ? Prisma.sql`l."priceTnd" ASC, l."createdAt" DESC`
        : p.sort === "price_desc"
          ? Prisma.sql`l."priceTnd" DESC, l."createdAt" DESC`
          : p.sort === "best_deal"
            ? Prisma.sql`(l."priceTnd" / NULLIF(m."guidePriceTnd", 0)) ASC NULLS LAST, l."createdAt" DESC`
            : Prisma.sql`COALESCE(l."publishedAt", l."createdAt") DESC`;

    const rows = await prisma.$queryRaw<{ id: string; total: bigint }[]>`
      SELECT l."id", COUNT(*) OVER() AS total
      FROM "Listing" l JOIN "CatalogModel" m ON m."id" = l."modelId"
      WHERE ${Prisma.join(where, " AND ")}
      ORDER BY ${order}
      LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`;

    let total = rows.length ? Number(rows[0].total) : 0;
    if (!rows.length && page > 1) {
      // Page past the end: still report the real total for the pager.
      const c = await prisma.$queryRaw<{ c: bigint }[]>`
        SELECT COUNT(*) AS c FROM "Listing" l JOIN "CatalogModel" m ON m."id" = l."modelId" WHERE ${Prisma.join(where, " AND ")}`;
      total = Number(c[0].c);
    }
    return { ids: rows.map((r) => r.id), total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
  }
  async indexListing() {}
  async removeListing() {}
}
