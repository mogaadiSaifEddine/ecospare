import type { Category, Condition } from "@prisma/client";

export const SORTS = ["newest", "price_asc", "price_desc", "best_deal"] as const;
export type Sort = (typeof SORTS)[number];

export type ListingSearchParams = {
  q?: string;
  category?: Category;
  brand?: string;
  conditions?: Condition[];
  city?: string;
  minPrice?: number;
  maxPrice?: number;
  testedOnly?: boolean;
  sort?: Sort;
  page?: number;
  pageSize?: number;
};

export type ListingSearchResult = { ids: string[]; total: number; page: number; pageSize: number; pageCount: number };

/** Search abstraction: Postgres FTS today, Meilisearch later (implement this interface + reindex hooks). */
export interface SearchService {
  searchListings(params: ListingSearchParams): Promise<ListingSearchResult>;
  /** Called after a listing is created/updated/status-changed. No-op for Postgres (data is in place). */
  indexListing(listingId: string): Promise<void>;
  removeListing(listingId: string): Promise<void>;
}
