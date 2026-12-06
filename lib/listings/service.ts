import type { Listing, User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { buildSearchText, isTested } from "@/lib/catalog";
import { DomainError } from "@/lib/errors";
import { searchService } from "@/lib/search";
import type { ListingParsed } from "@/lib/validation/listing";

async function loadModel(modelId: string) {
  const model = await prisma.catalogModel.findUnique({ where: { id: modelId } });
  if (!model) throw new DomainError("MODEL_NOT_FOUND");
  return model;
}

function derived(input: ListingParsed, model: { brand: string; name: string; category: string }, revoked: boolean) {
  return {
    modelId: input.modelId,
    condition: input.condition as Listing["condition"],
    priceTnd: input.priceTnd,
    city: input.city,
    usage: input.usage,
    description: input.description,
    evidence: input.evidence,
    photos: input.photos,
    serialPhotoIndex: Math.min(input.serialPhotoIndex, Math.max(0, input.photos.length - 1)),
    tested: isTested(input.evidence, revoked),
    searchText: buildSearchText({ ...model, description: input.description, usage: input.usage, city: input.city }),
  };
}

export async function createListing(user: User, input: ListingParsed) {
  const model = await loadModel(input.modelId);
  const publish = input.intent === "publish";
  const listing = await prisma.listing.create({
    data: {
      ...derived(input, model, false),
      sellerId: user.id,
      status: publish ? "ACTIVE" : "DRAFT",
      publishedAt: publish ? new Date() : null,
    },
  });
  await searchService().indexListing(listing.id);
  return listing;
}

export async function getOwnedListing(user: User, id: string) {
  const listing = await prisma.listing.findUnique({ where: { id } });
  if (!listing || listing.sellerId !== user.id) throw new DomainError("NOT_FOUND");
  return listing;
}

export async function updateListing(user: User, id: string, input: ListingParsed) {
  const existing = await getOwnedListing(user, id);
  if (!["DRAFT", "ACTIVE"].includes(existing.status)) throw new DomainError("LISTING_LOCKED");
  const model = await loadModel(input.modelId);
  const publish = input.intent === "publish";
  const status = existing.status === "ACTIVE" ? "ACTIVE" : publish ? "ACTIVE" : "DRAFT";
  const listing = await prisma.listing.update({
    where: { id },
    data: {
      ...derived(input, model, Boolean(existing.testedRevokedAt)),
      status,
      publishedAt: status === "ACTIVE" ? (existing.publishedAt ?? new Date()) : null,
    },
  });
  await searchService().indexListing(listing.id);
  return listing;
}

export async function changeListingStatus(user: User, id: string, action: "unpublish" | "remove" | "republish") {
  const l = await getOwnedListing(user, id);
  const allowed: Record<typeof action, string[]> = {
    unpublish: ["ACTIVE"],
    remove: ["DRAFT", "ACTIVE"],
    republish: ["DRAFT", "REMOVED"],
  };
  if (!allowed[action].includes(l.status)) throw new DomainError("LISTING_LOCKED");
  if (action === "republish" && l.photos.length < 3) throw new DomainError("PHOTOS_REQUIRED");
  const status = action === "unpublish" ? "DRAFT" : action === "remove" ? "REMOVED" : "ACTIVE";
  const updated = await prisma.listing.update({
    where: { id },
    data: { status, publishedAt: status === "ACTIVE" ? (l.publishedAt ?? new Date()) : l.publishedAt },
  });
  if (status === "ACTIVE") await searchService().indexListing(id);
  else await searchService().removeListing(id);
  return updated;
}
