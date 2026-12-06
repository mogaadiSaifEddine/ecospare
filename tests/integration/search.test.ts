import { beforeAll, describe, expect, it } from "vitest";
import { PostgresSearchService } from "@/lib/search/postgres";
import { makeListing, makeModel, makeUser, resetDb } from "./helpers";

const svc = new PostgresSearchService();

describe("PostgresSearchService", () => {
  let ids: Record<string, string> = {};
  beforeAll(async () => {
    await resetDb();
    const s = await makeUser();
    const gpu = await makeModel({ category: "GPU", brand: "NVIDIA", name: "GeForce RTX 3060 12GB", guidePriceTnd: 800 });
    const cpu = await makeModel({ category: "CPU", brand: "AMD", name: "Ryzen 5 5600", guidePriceTnd: 400 });
    ids = {
      cheapGpu: (await makeListing(s.id, gpu.id, { priceTnd: 600, tested: true, city: "Sfax" })).id,
      pricyGpu: (await makeListing(s.id, gpu.id, { priceTnd: 900 })).id,
      cpu: (await makeListing(s.id, cpu.id, { priceTnd: 380, condition: "LIKE_NEW" })).id,
      draft: (await makeListing(s.id, cpu.id, { status: "DRAFT" })).id,
    };
  });

  it("only returns active listings", async () => {
    const r = await svc.searchListings({});
    expect(r.total).toBe(3);
    expect(r.ids).not.toContain(ids.draft);
  });
  it("full-text search with prefixes", async () => {
    const r = await svc.searchListings({ q: "rtx 306" });
    expect(r.ids.sort()).toEqual([ids.cheapGpu, ids.pricyGpu].sort());
    expect((await svc.searchListings({ q: "ryzen" })).ids).toEqual([ids.cpu]);
  });
  it("filters by category, condition, city, price, tested", async () => {
    expect((await svc.searchListings({ category: "CPU" })).ids).toEqual([ids.cpu]);
    expect((await svc.searchListings({ conditions: ["LIKE_NEW"] })).ids).toEqual([ids.cpu]);
    expect((await svc.searchListings({ city: "Sfax" })).ids).toEqual([ids.cheapGpu]);
    expect((await svc.searchListings({ minPrice: 500, maxPrice: 800 })).ids).toEqual([ids.cheapGpu]);
    expect((await svc.searchListings({ testedOnly: true })).ids).toEqual([ids.cheapGpu]);
    expect((await svc.searchListings({ brand: "amd" })).ids).toEqual([ids.cpu]);
  });
  it("sorts by price and best deal (price ÷ guide)", async () => {
    expect((await svc.searchListings({ sort: "price_asc" })).ids).toEqual([ids.cpu, ids.cheapGpu, ids.pricyGpu]);
    expect((await svc.searchListings({ sort: "price_desc" })).ids[0]).toBe(ids.pricyGpu);
    // cheapGpu 600/800 = 0.75 ; cpu 380/400 = 0.95 ; pricyGpu 900/800 = 1.125
    expect((await svc.searchListings({ sort: "best_deal" })).ids).toEqual([ids.cheapGpu, ids.cpu, ids.pricyGpu]);
  });
  it("paginates", async () => {
    const r = await svc.searchListings({ sort: "price_asc", pageSize: 2, page: 2 });
    expect(r.ids).toEqual([ids.pricyGpu]);
    expect(r.pageCount).toBe(2);
    const past = await svc.searchListings({ pageSize: 2, page: 5 });
    expect(past.ids).toEqual([]);
    expect(past.total).toBe(3);
  });
});
