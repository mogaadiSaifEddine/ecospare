import { handlePaymentWebhook } from "@/lib/orders/service";
import { InvalidWebhookError } from "@/lib/payments";

export const dynamic = "force-dynamic";

async function handle(req: Request, provider: string) {
  if (!["mock", "konnect"].includes(provider)) return new Response("Not found", { status: 404 });
  if (provider === "mock" && process.env.PAYMENT_PROVIDER === "konnect") return new Response("Not found", { status: 404 });
  const raw = req.method === "POST" ? await req.text() : "";
  if (raw.length > 64_000) return new Response("Too large", { status: 413 });
  try {
    const result = await handlePaymentWebhook(provider, raw, req.headers, new URL(req.url).searchParams);
    return Response.json({ ok: true, status: result.status });
  } catch (e) {
    if (e instanceof InvalidWebhookError) return Response.json({ ok: false, error: e.message }, { status: 400 });
    console.error("[webhook]", provider, e);
    return Response.json({ ok: false }, { status: 500 }); // provider will retry
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  return handle(req, (await params).provider);
}
// Konnect notifies with GET ?payment_ref=…
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  return handle(req, (await params).provider);
}
