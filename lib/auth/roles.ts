import type { User } from "@prisma/client";
export const isStaff = (u: Pick<User, "role"> | null | undefined) => u?.role === "MODERATOR" || u?.role === "ADMIN";
export const isAdmin = (u: Pick<User, "role"> | null | undefined) => u?.role === "ADMIN";
