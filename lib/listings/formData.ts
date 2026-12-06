import { prisma } from "@/lib/db";
import type { ModelOption } from "@/app/sell/ListingForm";

export async function modelOptions(): Promise<ModelOption[]> {
  const models = await prisma.catalogModel.findMany({ orderBy: [{ category: "asc" }, { brand: "asc" }, { name: "asc" }] });
  return models.map((m) => ({
    id: m.id,
    category: m.category,
    brand: m.brand,
    name: m.name,
    specs: (m.specs ?? {}) as Record<string, unknown>,
    guidePriceTnd: Number(m.guidePriceTnd),
  }));
}
