import { PostgresSearchService } from "./postgres";
import type { SearchService } from "./types";

let service: SearchService | null = null;
export function searchService(): SearchService {
  if (!service) {
    if (process.env.SEARCH_DRIVER === "meilisearch") throw new Error("Meilisearch adapter not implemented yet");
    service = new PostgresSearchService();
  }
  return service;
}
export * from "./types";
