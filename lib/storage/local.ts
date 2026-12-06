import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StorageAdapter } from "./types";

const ROOT = path.resolve(process.env.LOCAL_STORAGE_DIR || ".data/uploads");

export function safeKeyPath(key: string) {
  if (!/^[a-z0-9][a-z0-9/_.-]*$/i.test(key) || key.includes("..")) throw new Error("Invalid storage key");
  const p = path.resolve(ROOT, key);
  if (!p.startsWith(ROOT + path.sep)) throw new Error("Invalid storage key");
  return p;
}

const TYPES: Record<string, string> = { ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png" };

/** Development adapter: files on local disk, public ones served by /api/files/[...key]. */
export class LocalDiskAdapter implements StorageAdapter {
  async put(key: string, body: Buffer) {
    const p = safeKeyPath(key);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, body);
    return `/api/files/${key}`;
  }
  async get(key: string) {
    try {
      const p = safeKeyPath(key);
      return { body: await readFile(p), contentType: TYPES[path.extname(p).toLowerCase()] ?? "application/octet-stream" };
    } catch {
      return null;
    }
  }
  async delete(key: string) {
    await unlink(safeKeyPath(key)).catch(() => {});
  }
}
