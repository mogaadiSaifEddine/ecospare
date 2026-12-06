import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { orderForUser } from "@/lib/orders/queries";
import { formatTnd, toMillimes, toTnd } from "@/lib/money";
import { HAPPY_PATH } from "@/lib/orders/stateMachine";
import { OrderStatusBadge } from "@/components/OrderStatusBadge";
import { OrderActions } from "./OrderActions";
import { OrderExtras } from "./extras";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("orders");
  return { title: t("detailTitle"), robots: { index: false } };
}

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ payment?: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/orders/${id}`);
  const found = await orderForUser(user, id);
  if (!found) notFound();
  const { order, actor } = found;
  const [t, ts, locale, f, sp] = await Promise.all([getTranslations("orders"), getTranslations("orderStatus"), getLocale(), getFormatter(), searchParams]);

  const item = toMillimes(order.itemTnd);
  const total = item + toMillimes(order.protectionFeeTnd) + toMillimes(order.shippingTnd);
  const net = item - toMillimes(order.commissionTnd);
  const reached = new Map(order.events.map((e) => [e.to, e.createdAt]));
  const sidePath = ["DISPUTED", "REFUNDED", "CANCELLED"].filter((s) => reached.has(s as never));
  const now = new Date();
  const canDispute = order.status === "DELIVERED" && !!order.releaseAt && order.releaseAt > now;
  const isSellerView = actor === "SELLER" || actor === "STAFF";
  const isBuyerView = actor === "BUYER" || actor === "STAFF";

  return (
    <div className="container-page max-w-4xl py-6">
      <Link href={`/orders${actor === "SELLER" ? "?tab=sales" : ""}`} className="inline-flex items-center text-sm text-slate-600 hover:underline">← {t("back")}</Link>
      {sp.payment === "succeeded" && order.status === "PAID" && <p role="status" className="mt-3 rounded-xl bg-brand-50 p-3 text-brand-900">{t("paymentOk")}</p>}
      {sp.payment === "failed" && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-red-800">{t("paymentFailed")}</p>}

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-3">
          <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
            {order.listing.photos[0] && <Image src={order.listing.photos[0]} alt="" fill sizes="80px" className="object-cover" />}
          </div>
          <div>
            <h1 className="text-xl font-bold">{order.listing.model.brand} {order.listing.model.name}</h1>
            <p className="text-sm text-slate-600">{t("orderNo", { id: order.id.slice(-8).toUpperCase() })} · {f.dateTime(order.createdAt, { dateStyle: "medium" })}</p>
          </div>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <section className="card p-4" aria-labelledby="timeline-h">
            <h2 id="timeline-h" className="font-bold">{t("timeline")}</h2>
            <ol className="mt-4 space-y-0">
              {[...HAPPY_PATH.filter((s) => !sidePath.length || reached.has(s as never)), ...sidePath].map((s, i, arr) => {
                const at = reached.get(s as never);
                const current = order.status === s;
                return (
                  <li key={s} className="relative flex gap-3 pb-5 last:pb-0">
                    {i < arr.length - 1 && <span aria-hidden="true" className={`absolute start-[11px] top-6 h-full w-0.5 ${at ? "bg-brand-500" : "bg-slate-200"}`} />}
                    <span aria-hidden="true" className={`relative z-10 grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${at ? (["DISPUTED", "REFUNDED", "CANCELLED"].includes(s) ? "bg-red-500 text-white" : "bg-brand-600 text-white") : "bg-slate-200 text-slate-500"}`}>
                      {at ? "✓" : i + 1}
                    </span>
                    <div>
                      <p className={`text-sm ${current ? "font-bold" : at ? "font-medium" : "text-slate-500"}`}>
                        {ts(s as never)}
                        {current && <span className="sr-only"> ({t("current")})</span>}
                      </p>
                      {at && <p className="text-xs text-slate-500">{f.dateTime(at, { dateStyle: "medium", timeStyle: "short" })}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
            {order.status === "DELIVERED" && order.releaseAt && (
              <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900" data-testid="release-info">
                {actor === "BUYER" ? t("releaseBuyer", { date: f.dateTime(order.releaseAt, { dateStyle: "full", timeStyle: "short" }) }) : t("releaseSeller", { date: f.dateTime(order.releaseAt, { dateStyle: "full", timeStyle: "short" }) })}
              </p>
            )}
          </section>

          <section className="card p-4" aria-labelledby="delivery-h">
            <h2 id="delivery-h" className="font-bold">{t(`deliveryShort.${order.delivery}`)}</h2>
            {order.delivery === "MEETUP" ? (
              actor === "BUYER" && order.handoverCode && ["PAID"].includes(order.status) ? (
                <div className="mt-2">
                  <p className="text-sm text-slate-600">{t("codeForBuyer")}</p>
                  <p className="mt-2 text-center font-mono text-4xl font-extrabold tracking-[0.4em]" data-testid="handover-code">{order.handoverCode}</p>
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-600">{t("meetupIn", { city: order.listing.city })}</p>
              )
            ) : (
              <dl className="mt-2 space-y-2 text-sm">
                {isSellerView && order.shippingAddress && (
                  <div><dt className="text-slate-500">{t("shipTo", { name: order.buyer.name ?? "" })}</dt><dd className="whitespace-pre-line font-medium">{order.shippingAddress}</dd></div>
                )}
                <div><dt className="text-slate-500">{t("tracking")}</dt><dd className="font-mono font-medium" data-testid="tracking-number">{order.trackingNumber ?? "—"}</dd></div>
              </dl>
            )}
          </section>

          <OrderExtras order={order} actor={actor} canDispute={canDispute} userId={user.id} />
        </div>

        <div className="space-y-4">
          <section className="card p-4">
            <h2 className="font-bold">{t("actions")}</h2>
            <div className="mt-3">
              <OrderActions orderId={order.id} status={order.status} delivery={order.delivery} actor={actor as "BUYER" | "SELLER" | "STAFF"} canDispute={canDispute} />
              {actor === "SELLER" && order.status !== "PAID" && <p className="text-sm text-slate-600">{t(`sellerHint.${order.status}`)}</p>}
              {actor === "BUYER" && ["PAID", "COMPLETED", "REFUNDED", "CANCELLED", "DISPUTED"].includes(order.status) && <p className="text-sm text-slate-600">{t(`buyerHint.${order.status}`)}</p>}
            </div>
          </section>

          {isBuyerView && (
            <section className="card p-4 text-sm" aria-labelledby="paid-h">
              <h2 id="paid-h" className="font-bold">{t("buyerAmounts")}</h2>
              <dl className="mt-2 space-y-1">
                <div className="flex justify-between"><dt>{t("item")}</dt><dd>{formatTnd(order.itemTnd, locale)}</dd></div>
                <div className="flex justify-between"><dt>{t("protection")}</dt><dd>{formatTnd(order.protectionFeeTnd, locale)}</dd></div>
                <div className="flex justify-between"><dt>{t("shipping")}</dt><dd>{formatTnd(order.shippingTnd, locale)}</dd></div>
                <div className="flex justify-between border-t border-slate-200 pt-1 font-bold"><dt>{t("total")}</dt><dd>{formatTnd(toTnd(total), locale)}</dd></div>
              </dl>
              <p className="mt-2 text-xs text-slate-500">{t(`methods.${order.paymentMethod}`)}</p>
            </section>
          )}
          {isSellerView && (
            <section className="card p-4 text-sm" aria-labelledby="payout-h">
              <h2 id="payout-h" className="font-bold">{t("sellerAmounts")}</h2>
              <dl className="mt-2 space-y-1">
                <div className="flex justify-between"><dt>{t("item")}</dt><dd>{formatTnd(order.itemTnd, locale)}</dd></div>
                <div className="flex justify-between"><dt>{t("commission")}</dt><dd>− {formatTnd(order.commissionTnd, locale)}</dd></div>
                <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-bold"><dt>{t("netPayout")}</dt><dd data-testid="seller-net">{formatTnd(toTnd(net), locale)}</dd></div>
              </dl>
              <p className="mt-2 text-xs text-slate-600" data-testid="payout-status">
                {order.paidOutAt
                  ? t("paidOut", { date: f.dateTime(order.paidOutAt, { dateStyle: "medium" }) })
                  : order.status === "COMPLETED" && order.payoutAt
                    ? t("payoutOn", { date: f.dateTime(order.payoutAt, { dateStyle: "medium", timeStyle: "short" }) })
                    : order.status === "REFUNDED" || order.status === "CANCELLED"
                      ? t("noPayout")
                      : t("payoutPending")}
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
