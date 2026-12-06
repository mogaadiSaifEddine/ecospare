import Image from "next/image";
import { getFormatter, getTranslations } from "next-intl/server";
import type { OrderDetail } from "@/lib/orders/queries";
import type { Actor } from "@/lib/orders/stateMachine";
import { DisputeForm, ReviewForm } from "./ExtrasClient";

/** Dispute and review panels. */
export async function OrderExtras({ order, actor, canDispute, userId }: { order: OrderDetail; actor: Actor; canDispute: boolean; userId: string }) {
  const [t, f] = await Promise.all([getTranslations("orderExtras"), getFormatter()]);
  const myReview = order.reviews.find((r) => r.authorId === userId);
  const theirReview = order.reviews.find((r) => r.authorId !== userId);
  return (
    <>
      {order.dispute && (
        <section className="card p-4" aria-labelledby="dispute-h" data-testid="dispute-panel">
          <h2 id="dispute-h" className="font-bold">{t("disputeTitle")}</h2>
          {(() => {
            const m = order.dispute.reason.match(/^\[([A-Z_]+)\]\s*([\s\S]*)$/);
            return (
              <>
                {m && t.has(`categories.${m[1]}`) && <p className="mt-2 text-sm font-semibold">{t(`categories.${m[1]}` as never)}</p>}
                <p className="mt-1 whitespace-pre-line text-sm">{m ? m[2] : order.dispute.reason}</p>
              </>
            );
          })()}
          {order.dispute.evidence.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2">
              {order.dispute.evidence.map((src) => (
                <li key={src} className="relative size-20 overflow-hidden rounded-lg bg-slate-100">
                  <a href={src} target="_blank" rel="noreferrer"><Image src={src} alt={t("evidencePhoto")} fill sizes="80px" className="object-cover" /></a>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-sm text-slate-600">
            {order.dispute.decision
              ? t(order.dispute.decision === "REFUND" ? "decidedRefund" : "decidedRelease", { date: f.dateTime(order.dispute.resolvedAt!, { dateStyle: "medium" }) })
              : t("underReview")}
          </p>
          {order.dispute.notes && <p className="mt-1 text-sm"><span className="font-semibold">{t("moderatorNotes")} : </span>{order.dispute.notes}</p>}
        </section>
      )}

      {actor === "BUYER" && canDispute && !order.dispute && (
        <section id="dispute" className="card scroll-mt-20 p-4" aria-labelledby="open-dispute-h">
          <h2 id="open-dispute-h" className="font-bold">{t("openTitle")}</h2>
          <p className="mt-1 text-sm text-slate-600">{t("openHelp")}</p>
          <DisputeForm orderId={order.id} />
        </section>
      )}

      {order.status === "COMPLETED" && (actor === "BUYER" || actor === "SELLER") && (
        <section className="card p-4" aria-labelledby="review-h">
          <h2 id="review-h" className="font-bold">{actor === "BUYER" ? t("reviewSeller") : t("reviewBuyer")}</h2>
          {myReview ? (
            <p className="mt-2 text-sm" data-testid="my-review">
              <span aria-label={t("starsAria", { n: myReview.stars })} className="text-amber-500">{"★".repeat(myReview.stars)}<span className="text-slate-300">{"★".repeat(5 - myReview.stars)}</span></span> {myReview.text}
            </p>
          ) : (
            <ReviewForm orderId={order.id} />
          )}
          {theirReview && (
            <p className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-700">
              {t("theirReview")} : <span className="text-amber-500">{"★".repeat(theirReview.stars)}</span> {theirReview.text}
            </p>
          )}
        </section>
      )}
    </>
  );
}
