import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { StorageAdapter } from "./types";
import { LocalDiskAdapter } from "./local";
import { S3Adapter } from "./s3";

let adapter: StorageAdapter | null = null;
export function storage(): StorageAdapter {
  if (!adapter) adapter = process.env.STORAGE_DRIVER === "s3" ? new S3Adapter() : new LocalDiskAdapter();
  return adapter;
}
export function setStorageForTests(a: StorageAdapter) {
  adapter = a;
}

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif"]);

export class UploadError extends Error {}

/**
 * Validates and normalises an uploaded image: re-encodes to WebP (max 1600px), applies EXIF
 * rotation and strips all metadata (GPS location etc.). Returns the stored URL or key.
 */
export async function storeImage(file: File, prefix: "listings" | "disputes" | "private/id"): Promise<string> {
  if (!(file instanceof File) || file.size === 0) throw new UploadError("EMPTY");
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError("TOO_LARGE");
  if (!ALLOWED.has(file.type)) throw new UploadError("BAD_TYPE");
  let out: Buffer;
  try {
    out = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new UploadError("BAD_IMAGE");
  }
  const d = new Date();
  const key = `${prefix}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.webp`;
  return storage().put(key, out, "image/webp");
}
