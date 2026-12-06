import { z } from "zod";
import { CITIES, CONDITIONS } from "@/lib/catalog";

export const MIN_PHOTOS = 3;
export const MAX_PHOTOS = 8;

/** Only accept photo URLs that our own storage produced. */
export function isOwnPhotoUrl(url: string) {
  if (/^\/seed\/[a-z0-9-]+\.webp$/i.test(url)) return true;
  if (/^\/api\/files\/listings\/[a-z0-9/_.-]+\.webp$/i.test(url) && !url.includes("..")) return true;
  const pub = process.env.S3_PUBLIC_URL?.replace(/\/$/, "");
  return Boolean(pub && url.startsWith(`${pub}/listings/`) && !url.includes(".."));
}

export const evidenceItemSchema = z.object({
  label: z.string().trim().min(1).max(60),
  value: z.string().trim().min(1).max(120),
});

const price = z.coerce
  .number({ error: "price" })
  .positive({ error: "price" })
  .max(100_000, { error: "price" })
  .transform((n) => Math.round(n * 1000) / 1000);

export const listingInputSchema = z
  .object({
    modelId: z.string().min(1, { error: "model" }).max(40),
    condition: z.enum(CONDITIONS as [string, ...string[]], { error: "condition" }),
    priceTnd: price,
    city: z.enum(CITIES, { error: "city" }),
    usage: z.string().trim().max(200).default(""),
    description: z.string().trim().max(3000).default(""),
    // Empty rows from the form are dropped before validation.
    evidence: z
      .array(z.object({ label: z.string(), value: z.string() }))
      .max(10)
      .transform((rows) => rows.filter((r) => r.label.trim() && r.value.trim()))
      .pipe(z.array(evidenceItemSchema)),
    photos: z.array(z.string().max(500).refine(isOwnPhotoUrl, "photo")).max(MAX_PHOTOS, { error: "photosMax" }),
    serialPhotoIndex: z.coerce.number().int().min(0).default(0),
    intent: z.enum(["draft", "publish"]),
  })
  .superRefine((v, ctx) => {
    if (v.intent !== "publish") return;
    if (v.photos.length < MIN_PHOTOS) ctx.addIssue({ code: "custom", path: ["photos"], message: "photosMin" });
    if (v.serialPhotoIndex >= v.photos.length) ctx.addIssue({ code: "custom", path: ["serialPhotoIndex"], message: "serialPhoto" });
  });

export type ListingInput = z.input<typeof listingInputSchema>;
export type ListingParsed = z.output<typeof listingInputSchema>;

/** Flattens Zod issues to { field: messageKey } for the form. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message && /^[a-zA-Z]+$/.test(issue.message) ? issue.message : "invalid";
  }
  return out;
}
