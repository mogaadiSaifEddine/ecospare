"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { actionUser } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rateLimit";
import { storeImage, UploadError } from "@/lib/storage";
import { listingInputSchema, fieldErrors, type ListingInput } from "@/lib/validation/listing";
import { createListing, updateListing, changeListingStatus } from "@/lib/listings/service";
import { toActionError, type ActionResult } from "@/lib/errors";

export async function uploadListingPhotoAction(formData: FormData): Promise<ActionResult<{ url: string }>> {
  try {
    const user = await actionUser();
    await enforceRateLimit(`upload:${user.id}`, 60, 60 * 60);
    const file = formData.get("file");
    if (!(file instanceof File)) return { ok: false, error: "EMPTY" };
    const url = await storeImage(file, "listings");
    return { ok: true, data: { url } };
  } catch (e) {
    if (e instanceof UploadError) return { ok: false, error: `UPLOAD_${e.message}` };
    return toActionError(e);
  }
}

export async function saveListingAction(listingId: string | null, input: ListingInput): Promise<ActionResult<{ id: string; status: string }>> {
  try {
    const user = await actionUser();
    const parsed = listingInputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "VALIDATION", fields: fieldErrors(parsed.error) };
    let listing;
    if (listingId) {
      listing = await updateListing(user, listingId, parsed.data);
    } else {
      const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
      await enforceRateLimit(`listing:create:${user.id}`, 10, 60 * 60);
      await enforceRateLimit(`listing:create:ip:${ip}`, 30, 60 * 60);
      listing = await createListing(user, parsed.data);
    }
    revalidatePath("/");
    revalidatePath("/browse");
    return { ok: true, data: { id: listing.id, status: listing.status } };
  } catch (e) {
    return toActionError(e);
  }
}

export async function changeListingStatusAction(listingId: string, action: "unpublish" | "remove" | "republish"): Promise<ActionResult> {
  try {
    const user = await actionUser();
    await changeListingStatus(user, listingId, action);
    revalidatePath("/my-listings");
    revalidatePath(`/listing/${listingId}`);
    return { ok: true };
  } catch (e) {
    return toActionError(e);
  }
}
