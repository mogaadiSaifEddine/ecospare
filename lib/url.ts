import { headers } from "next/headers";

/** Absolute base URL of the current request (falls back to APP_URL). */
export async function baseUrl() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
  return process.env.APP_URL ?? "http://localhost:3000";
}
