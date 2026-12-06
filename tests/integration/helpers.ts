import type { Category, Condition, User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { buildSearchText } from "@/lib/catalog";

export async function resetDb() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
}

let n = 0;
export async function makeUser(data: Partial<User> = {}) {
  n++;
  return prisma.user.create({ data: { name: `User ${n}`, email: `u${n}-${Date.now()}@test.tn`, city: "Tunis", ...data } as never });
}

export async function makeModel(data: { category?: Category; brand?: string; name?: string; guidePriceTnd?: number } = {}) {
  n++;
  return prisma.catalogModel.create({
    data: { category: data.category ?? "GPU", brand: data.brand ?? "NVIDIA", name: data.name ?? `Model ${n}`, guidePriceTnd: data.guidePriceTnd ?? 800, specs: {} },
  });
}

export async function makeListing(sellerId: string, modelId: string, data: { priceTnd?: number; condition?: Condition; city?: string; tested?: boolean; status?: "ACTIVE" | "DRAFT" } = {}) {
  const model = await prisma.catalogModel.findUniqueOrThrow({ where: { id: modelId } });
  return prisma.listing.create({
    data: {
      sellerId,
      modelId,
      priceTnd: data.priceTnd ?? 700,
      condition: data.condition ?? "GOOD",
      city: data.city ?? "Tunis",
      tested: data.tested ?? false,
      status: data.status ?? "ACTIVE",
      photos: ["/seed/a-1.webp", "/seed/a-2.webp", "/seed/a-3.webp"],
      publishedAt: new Date(),
      searchText: buildSearchText({ ...model, city: data.city ?? "Tunis" }),
    },
  });
}
