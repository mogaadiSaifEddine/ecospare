import { redirect } from "next/navigation";
import type { Role, User } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";

/** Current user loaded from the DB (role/ban status are always fresh, not taken from the JWT). */
export async function getCurrentUser(): Promise<User | null> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.bannedAt) return null;
  return user;
}

export async function requireUser(next?: string): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return user;
}

export const isStaff = (u: Pick<User, "role"> | null | undefined) => u?.role === "MODERATOR" || u?.role === "ADMIN";

export async function requireRole(roles: Role[]): Promise<User> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/");
  return user;
}

export class AuthError extends Error {
  constructor(msg = "UNAUTHORIZED") {
    super(msg);
  }
}

/** For server actions: throws instead of redirecting. */
export async function actionUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError();
  return user;
}

export async function actionStaff(roles: Role[] = ["MODERATOR", "ADMIN"]): Promise<User> {
  const user = await actionUser();
  if (!roles.includes(user.role)) throw new AuthError("FORBIDDEN");
  return user;
}
