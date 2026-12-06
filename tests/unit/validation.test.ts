import { describe, expect, it } from "vitest";
import { listingInputSchema, isOwnPhotoUrl } from "@/lib/validation/listing";
import { parseBrowseParams, browseQueryString } from "@/lib/validation/browse";
import { toPrefixTsQuery } from "@/lib/search/postgres";
import { isTested } from "@/lib/catalog";

const base = {
  modelId: "m1",
  condition: "GOOD",
  priceTnd: "760",
  city: "Tunis",
  usage: "",
  description: "",
  evidence: [{ label: "", value: "" }],
  photos: ["/seed/a-1.webp", "/seed/a-2.webp", "/api/files/listings/2026/12/x.webp"],
  serialPhotoIndex: 2,
  intent: "publish",
};

describe("listing validation", () => {
  it("accepts a valid publish payload and drops empty evidence rows", () => {
    const r = listingInputSchema.parse(base);
    expect(r.priceTnd).toBe(760);
    expect(r.evidence).toEqual([]);
  });
  it("requires 3–8 photos and a serial photo when publishing", () => {
    const r = listingInputSchema.safeParse({ ...base, photos: base.photos.slice(0, 2), serialPhotoIndex: 0 });
    expect(r.success).toBe(false);
    const r2 = listingInputSchema.safeParse({ ...base, serialPhotoIndex: 5 });
    expect(r2.success).toBe(false);
  });
  it("allows drafts with fewer photos", () => {
    expect(listingInputSchema.safeParse({ ...base, photos: [], serialPhotoIndex: 0, intent: "draft" }).success).toBe(true);
  });
  it("rejects foreign photo URLs and bad prices", () => {
    expect(isOwnPhotoUrl("https://evil.example/x.webp")).toBe(false);
    expect(isOwnPhotoUrl("/api/files/listings/../private/id/x.webp")).toBe(false);
    expect(listingInputSchema.safeParse({ ...base, priceTnd: "-5" }).success).toBe(false);
    expect(listingInputSchema.safeParse({ ...base, priceTnd: "abc" }).success).toBe(false);
    expect(listingInputSchema.safeParse({ ...base, city: "Paris" }).success).toBe(false);
  });
  it("tested requires at least one complete evidence item and no revocation", () => {
    expect(isTested([{ label: "SMART", value: "96 %" }], false)).toBe(true);
    expect(isTested([{ label: "SMART", value: " " }], false)).toBe(false);
    expect(isTested([{ label: "SMART", value: "96 %" }], true)).toBe(false);
  });
});

describe("browse params", () => {
  it("parses and ignores junk", () => {
    const p = parseBrowseParams({ q: " rtx ", category: "GPU", condition: ["GOOD", "BAD"], min: "100", max: "x", sort: "nope", page: "-1", tested: "1" });
    expect(p).toMatchObject({ q: "rtx", category: "GPU", conditions: ["GOOD"], minPrice: 100, maxPrice: undefined, sort: "newest", page: 1, testedOnly: true });
  });
  it("round-trips into a query string", () => {
    const p = parseBrowseParams({ q: "ryzen", sort: "best_deal" });
    expect(browseQueryString(p, { page: 2 })).toBe("?q=ryzen&sort=best_deal&page=2");
  });
  it("builds safe prefix tsqueries", () => {
    expect(toPrefixTsQuery("RTX 306")).toBe("rtx:* & 306:*");
    expect(toPrefixTsQuery("Mémoire DDR4-3200")).toBe("memoire:* & ddr4:* & 3200:*");
    expect(toPrefixTsQuery("'; DROP TABLE --")).toBe("drop:* & table:*");
    expect(toPrefixTsQuery("!!!")).toBeNull();
  });
});
