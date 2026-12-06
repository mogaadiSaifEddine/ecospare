import { isAuthorizedCron } from "@/lib/cron";
import { runEscrowJobs } from "@/lib/orders/service";
import { expireOffers } from "@/lib/offers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Hourly: auto-release orders past releaseAt, pay out due sellers, cancel abandoned checkouts, expire offers. */
export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) return new Response("Unauthorized", { status: 401 });
  const escrow = await runEscrowJobs();
  const offers = await expireOffers();
  return Response.json({ ok: true, ...escrow, expiredOffers: offers });
}
