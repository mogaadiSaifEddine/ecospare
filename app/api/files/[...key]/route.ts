import { storage } from "@/lib/storage";

/** Serves public uploads for the local disk adapter. Private files (private/*) are never served here. */
export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  if (key.startsWith("private/")) return new Response("Not found", { status: 404 });
  const obj = await storage().get(key).catch(() => null);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(obj.body), {
    headers: { "Content-Type": obj.contentType, "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
