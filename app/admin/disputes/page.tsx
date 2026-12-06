import Image from "next/image";
import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { formatTnd } from "@/lib/money";
import { ActionButton } from "@/components/ActionButton";
import { forceDeliverAction } from "../actions";
import { ResolveForm } from "./ResolveForm";

export default async function DisputesPage() {
  const [t, f, locale] = await Promise.all([getTranslations("admin"), getFormatter(), getLocale()]);
  const weekAgo = new Date(Date.now() - 7 * 24 * 3600_000);
  const [open, resolved, stuck] = await Promise.all([
    prisma.dispute.findMany({
      where: { decision: null },
      include: {
        order: {
          include: {
            listing: { include: { model: true } },
            buyer: { select: { id: true, name: true, email: true } },
            seller: { select: { id: true, name: true, email: true, completedSales: true } },
            events: { orderBy: { createdAt: "asc" } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.dispute.findMany({ where: { decision: { not: null } }, include: { order: { include: { listing: { include: { model: true } } } }, resolvedBy: { select: { name: true } } }, orderBy: { resolvedAt: "desc" }, take: 20 }),
    prisma.order.findMany({ where: { status: "SHIPPED", shippedAt: { lte: weekAgo } }, include: { listing: { include: { model: true } } }, take: 50 }),
  ]);
  return (
    <div className="space-y-8">
      <section aria-labelledby="open-h">
        <h2 id="open-h" className="text-lg font-bold">{t("disputes.open", { count: open.length })}</h2>
        {open.length === 0 && <p className="mt-2 text-slate-600">{t("empty")}</p>}
        <ul className="mt-3 space-y-4">
          {open.map((d) => {
            const o = d.order;
            return (
              <li key={d.id} className="card grid gap-4 p-4 md:grid-cols-[1fr_22rem]" data-testid="dispute-card">
                <div>
                  <Link href={`/orders/${o.id}`} className="inline-flex items-center font-semibold hover:underline">{o.listing.model.brand} {o.listing.model.name}</Link>
                  <p className="text-sm text-slate-600">
                    {t("disputes.parties", { buyer: o.buyer.name ?? o.buyer.email ?? "—", seller: o.seller.name ?? o.seller.email ?? "—" })} · {formatTnd(o.itemTnd, locale)} · {o.delivery}
                  </p>
                  <p className="text-xs text-slate-500">{t("disputes.openedOn", { date: f.dateTime(d.createdAt, { dateStyle: "medium", timeStyle: "short" }) })}</p>
                  <p className="mt-3 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm">{d.reason}</p>
                  {d.evidence.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {d.evidence.map((src) => (
                        <li key={src} className="relative size-24 overflow-hidden rounded-lg bg-slate-100">
                          <a href={src} target="_blank" rel="noreferrer"><Image src={src} alt={t("disputes.evidence")} fill sizes="96px" className="object-cover" /></a>
                        </li>
                      ))}
                    </ul>
                  )}
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer font-medium">{t("disputes.history")}</summary>
                    <ol className="mt-2 space-y-1 text-xs text-slate-600">
                      {o.events.map((e) => <li key={e.id}>{f.dateTime(e.createdAt, { dateStyle: "short", timeStyle: "short" })} — {e.from ?? "∅"} → {e.to}{e.note ? ` (${e.note})` : ""}</li>)}
                    </ol>
                  </details>
                  <p className="mt-2 text-xs"><Link href={`/listing/${o.listingId}`} className="inline-flex items-center text-brand-700 hover:underline">{t("disputes.viewListing")}</Link></p>
                </div>
                <ResolveForm orderId={o.id} />
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="stuck-h">
        <h2 id="stuck-h" className="text-lg font-bold">{t("disputes.stuck", { count: stuck.length })}</h2>
        <p className="text-sm text-slate-600">{t("disputes.stuckHelp")}</p>
        <ul className="mt-3 space-y-2">
          {stuck.map((o) => (
            <li key={o.id} className="card flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <Link href={`/orders/${o.id}`} className="inline-flex items-center hover:underline">{o.listing.model.name} · {o.trackingNumber}</Link>
              <ActionButton action={forceDeliverAction.bind(null, o.id)} confirm={t("confirm")}>{t("disputes.forceDeliver")}</ActionButton>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="resolved-h">
        <h2 id="resolved-h" className="text-lg font-bold">{t("disputes.resolved")}</h2>
        <table className="card mt-3 w-full overflow-hidden text-sm">
          <thead className="bg-slate-50 text-start text-xs uppercase text-slate-500">
            <tr><th className="p-2 text-start">{t("disputes.item")}</th><th className="p-2 text-start">{t("disputes.decision")}</th><th className="p-2 text-start">{t("disputes.by")}</th><th className="p-2 text-start">{t("disputes.date")}</th></tr>
          </thead>
          <tbody>
            {resolved.map((d) => (
              <tr key={d.id} className="border-t border-slate-100">
                <td className="p-2"><Link href={`/orders/${d.orderId}`} className="hover:underline">{d.order.listing.model.name}</Link></td>
                <td className="p-2">{d.decision === "REFUND" ? t("disputes.refund") : t("disputes.release")}</td>
                <td className="p-2">{d.resolvedBy?.name}</td>
                <td className="p-2">{d.resolvedAt && f.dateTime(d.resolvedAt, { dateStyle: "short" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
