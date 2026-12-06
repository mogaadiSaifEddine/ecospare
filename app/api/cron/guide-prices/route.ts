import { isAuthorizedCron } from "@/lib/cron";
import { recomputeGuidePrices } from "@/lib/guidePrices";

export const dynamic = "force-dynamic";

/** Nightly: recompute catalog guide prices from completed sales. */
export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) return new Response("Unauthorized", { status: 401 });
  return Response.json({ ok: true, ...(await recomputeGuidePrices()) });
}
