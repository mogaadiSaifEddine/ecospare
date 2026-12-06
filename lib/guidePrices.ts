import { prisma } from "./db";
import { median, toDecimalString, toMillimes } from "./money";

/** Nightly: guide price = median item price of completed sales over the last 90 days (min 3 sales). */
export async function recomputeGuidePrices(now = new Date(), minSales = 3) {
  const since = new Date(now.getTime() - 90 * 24 * 3600_000);
  const orders = await prisma.order.findMany({
    where: { status: "COMPLETED", completedAt: { gte: since } },
    select: { itemTnd: true, listing: { select: { modelId: true } } },
  });
  const byModel = new Map<string, number[]>();
  for (const o of orders) {
    const arr = byModel.get(o.listing.modelId) ?? [];
    arr.push(toMillimes(o.itemTnd));
    byModel.set(o.listing.modelId, arr);
  }
  let updated = 0;
  for (const [modelId, prices] of byModel) {
    if (prices.length < minSales) continue;
    const m = median(prices)!;
    await prisma.catalogModel.update({ where: { id: modelId }, data: { guidePriceTnd: toDecimalString(m) } });
    updated++;
  }
  return { models: byModel.size, updated };
}
