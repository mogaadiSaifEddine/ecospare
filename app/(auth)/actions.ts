"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthError as NextAuthError } from "next-auth";
import { z } from "zod";
import { signIn, signOut, devLoginEnabled } from "@/auth";
import { LOCALE_COOKIE, isLocale } from "@/i18n/request";
import { rateLimit } from "@/lib/rateLimit";

/** Only allow same-site relative redirects. */
function safeNext(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

export type LoginState = { error?: "invalidEmail" | "rateLimited" | "failed" } | undefined;

export async function magicLinkAction(_: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = z.string().trim().toLowerCase().email().safeParse(formData.get("email"));
  if (!parsed.success) return { error: "invalidEmail" };
  const rl = await rateLimit(`login:${await clientIp()}`, 10, 15 * 60);
  if (!rl.ok) return { error: "rateLimited" };
  try {
    await signIn("nodemailer", { email: parsed.data, redirectTo: safeNext(formData.get("next")) });
  } catch (e) {
    if (e instanceof NextAuthError) return { error: "failed" };
    throw e; // redirect
  }
}

export async function googleAction(formData: FormData) {
  await signIn("google", { redirectTo: safeNext(formData.get("next")) });
}

export async function devLoginAction(formData: FormData) {
  if (!devLoginEnabled) throw new Error("Dev login disabled");
  const email = z.string().email().parse(formData.get("email"));
  await signIn("dev-login", { email, redirectTo: safeNext(formData.get("next")) });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}

export async function setLocaleAction(formData: FormData) {
  const locale = formData.get("locale");
  if (isLocale(locale)) {
    (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
  const ref = (await headers()).get("referer");
  let back = "/";
  if (ref) {
    try {
      const u = new URL(ref);
      back = u.pathname + u.search;
    } catch {}
  }
  redirect(back);
}
