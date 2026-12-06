import { z } from "zod";
import { verify } from "@/lib/payments/signature";
import { markDeliveredBySystem } from "@/lib/orders/service";
import { DomainError } from "@/lib/errors";

/**
 * Courier delivery notifications (generic, HMAC-signed with COURIER_WEBHOOK_SECRET in `x-courier-signature`).
 * Body: { "orderId": "...", "event": "delivered" }. Wire a real courier (Aramex, Rapid-Poste…) to this shape.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verify(raw, req.headers.get("x-courier-signature"), process.env.COURIER_WEBHOOK_SECRET ?? "")) {
    return Response.json({ ok: false, error: "BAD_SIGNATURE" }, { status: 400 });
  }
  const parsed = z.object({ orderId: z.string().min(1), event: z.literal("delivered") }).safeParse(JSON.parse(raw || "{}"));
  if (!parsed.success) return Response.json({ ok: false, error: "BAD_BODY" }, { status: 400 });
  try {
    await markDeliveredBySystem(parsed.data.orderId, "SYSTEM");
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof DomainError) return Response.json({ ok: false, error: e.code }, { status: 409 });
    throw e;
  }
}
