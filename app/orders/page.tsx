import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { ordersForUser } from "@/lib/orders/queries";
import { formatTnd, toMillimes, toTnd } from "@/lib/money";
import { OrderStatusBadge } from "@/components/OrderStatusBadge";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("orders");
  return { title: t("title") };
}

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser("/orders");
  const tab = (await searchParams).tab === "sales" ? "sales" : "purchases";
  const [t, locale, f, orders] = await Promise.all([getTranslations("orders"), getLocale(), getFormatter(), ordersForUser(user.id, tab === "sales" ? "seller" : "buyer")]);
  return (
    <div className="container-page max-w-4xl py-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <div role="tablist" aria-label={t("title")} className="mt-4 inline-flex rounded-xl bg-slate-200 p-1">
        {(["purchases", "sales"] as const).map((k) => (
          <Link key={k} role="tab" aria-selected={tab === k} href={`/orders?tab=${k}`} className={`btn ${tab === k ? "bg-white shadow" : "text-slate-700"}`}>
            {t(k)}
          </Link>
        ))}
      </div>
      {orders.length === 0 ? (
        <p className="card mt-6 p-6 text-center text-slate-600">{t(tab === "sales" ? "emptySales" : "emptyPurchases")}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {orders.map((o) => {
            const amount = tab === "sales" ? toTnd(toMillimes(o.itemTnd) - toMillimes(o.commissionTnd)) : toTnd(toMillimes(o.itemTnd) + toMillimes(o.protectionFeeTnd) + toMillimes(o.shippingTnd));
            return (
              <li key={o.id} className="card relative flex items-center gap-3 p-3">
                <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  {o.listing.photos[0] && <Image src={o.listing.photos[0]} alt="" fill sizes="80px" className="object-cover" />}
                </div>
                <div className="min-w-0 flex-1">
                  <Link href={`/orders/${o.id}`} className="font-semibold after:absolute after:inset-0 hover:underline">{o.listing.model.brand} {o.listing.model.name}</Link>
                  <p className="text-sm text-slate-600">{f.dateTime(o.createdAt, { dateStyle: "medium" })} · {t(`deliveryShort.${o.delivery}`)}</p>
                </div>
                <div className="text-end">
                  <OrderStatusBadge status={o.status} />
                  <p className="mt-1 font-bold">{formatTnd(amount, locale)}</p>
                  <p className="text-xs text-slate-500">{tab === "sales" ? t("netPayout") : t("totalPaid")}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
