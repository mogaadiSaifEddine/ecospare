import { getCurrentUser, isStaff } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { storage } from "@/lib/storage";

/** Streams a private ID document to staff only. Never cached. */
export async function GET(_: Request, { params }: { params: Promise<{ userId: string }> }) {
  const staff = await getCurrentUser();
  if (!isStaff(staff)) return new Response("Not found", { status: 404 });
  const user = await prisma.user.findUnique({ where: { id: (await params).userId }, select: { idDocumentKey: true } });
  if (!user?.idDocumentKey) return new Response("Not found", { status: 404 });
  const obj = await storage().get(user.idDocumentKey);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(obj.body), { headers: { "Content-Type": obj.contentType, "Cache-Control": "private, no-store" } });
}
