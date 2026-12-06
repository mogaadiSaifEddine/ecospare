import { z } from "zod";
import { CATEGORIES, CITIES, CONDITIONS } from "@/lib/catalog";
import { SORTS, type ListingSearchParams } from "@/lib/search/types";
import type { Category, Condition } from "@prisma/client";

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const all = (v: string | string[] | undefined) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const num = z.coerce.number().finite().min(0).max(1_000_000);

/** Lenient parsing of /browse query params: anything invalid is simply ignored. */
export function parseBrowseParams(raw: Raw): ListingSearchParams {
  const q = first(raw.q)?.trim().slice(0, 100) || undefined;
  const category = (CATEGORIES as string[]).includes(first(raw.category) ?? "") ? (first(raw.category) as Category) : undefined;
  const brand = first(raw.brand)?.trim().slice(0, 50) || undefined;
  const conditions = all(raw.condition).filter((c): c is Condition => (CONDITIONS as string[]).includes(c));
  const city = (CITIES as readonly string[]).includes(first(raw.city) ?? "") ? first(raw.city) : undefined;
  const minP = num.safeParse(first(raw.min));
  const maxP = num.safeParse(first(raw.max));
  const sort = (SORTS as readonly string[]).includes(first(raw.sort) ?? "") ? (first(raw.sort) as ListingSearchParams["sort"]) : "newest";
  const page = z.coerce.number().int().min(1).max(1000).safeParse(first(raw.page));
  return {
    q,
    category,
    brand,
    conditions: conditions.length ? conditions : undefined,
    city,
    minPrice: first(raw.min) && minP.success ? minP.data : undefined,
    maxPrice: first(raw.max) && maxP.success ? maxP.data : undefined,
    testedOnly: first(raw.tested) === "1",
    sort,
    page: page.success ? page.data : 1,
  };
}

export function browseQueryString(p: ListingSearchParams, overrides: Partial<ListingSearchParams> = {}) {
  const v = { ...p, ...overrides };
  const s = new URLSearchParams();
  if (v.q) s.set("q", v.q);
  if (v.category) s.set("category", v.category);
  if (v.brand) s.set("brand", v.brand);
  v.conditions?.forEach((c) => s.append("condition", c));
  if (v.city) s.set("city", v.city);
  if (v.minPrice != null) s.set("min", String(v.minPrice));
  if (v.maxPrice != null) s.set("max", String(v.maxPrice));
  if (v.testedOnly) s.set("tested", "1");
  if (v.sort && v.sort !== "newest") s.set("sort", v.sort);
  if (v.page && v.page > 1) s.set("page", String(v.page));
  const str = s.toString();
  return str ? `?${str}` : "";
}
