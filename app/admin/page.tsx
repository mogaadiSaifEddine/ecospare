import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { getStats } from "@/lib/admin/service";
import { formatTnd } from "@/lib/money";

export default async function AdminOverview() {
  const [t, ts, locale, s] = await Promise.all([getTranslations("admin"), getTranslations("orderStatus"), getLocale(), getStats()]);
  const tiles = [
    { label: t("stats.gmv30"), value: formatTnd(s.gmv30, locale), sub: t("stats.ordersCount", { count: s.completed30 }) },
    { label: t("stats.gmvAll"), value: formatTnd(s.gmvAll, locale), sub: t("stats.ordersCount", { count: s.completedOrders }) },
    { label: t("stats.revenue"), value: formatTnd(s.revenueAll, locale), sub: t("stats.revenueSub") },
    { label: t("stats.disputeRate"), value: `${(s.disputeRate * 100).toFixed(1)} %`, sub: t("stats.disputesCount", { count: s.disputes }) },
    { label: t("stats.orders"), value: String(s.totalOrders), sub: "" },
    { label: t("stats.activeListings"), value: String(s.activeListings), sub: "" },
    { label: t("stats.users"), value: String(s.users), sub: "" },
  ];
  const queues = [
    { href: "/admin/disputes", label: t("queues.disputes"), n: s.queues.openDisputes },
    { href: "/admin/moderation", label: t("queues.messages"), n: s.queues.flaggedMessages },
    { href: "/admin/moderation", label: t("queues.reports"), n: s.queues.openReports },
    { href: "/admin/users", label: t("queues.ids"), n: s.queues.pendingIds },
  ];
  return (
    <div className="space-y-8">
      <section aria-labelledby="queues-h">
        <h2 id="queues-h" className="text-lg font-bold">{t("queues.title")}</h2>
        <ul className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          {queues.map((q) => (
            <li key={q.label}>
              <Link href={q.href} className={`card flex min-h-20 flex-col justify-center p-4 hover:border-brand-500 ${q.n ? "border-amber-300 bg-amber-50" : ""}`}>
                <span className="text-2xl font-bold">{q.n}</span>
                <span className="text-sm text-slate-600">{q.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="stats-h">
        <h2 id="stats-h" className="text-lg font-bold">{t("stats.title")}</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          {tiles.map((tile) => (
            <div key={tile.label} className="card p-4">
              <dt className="text-sm text-slate-600">{tile.label}</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums" data-testid={`stat-${tile.label}`}>{tile.value}</dd>
              {tile.sub && <dd className="text-xs text-slate-500">{tile.sub}</dd>}
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="status-h">
        <h2 id="status-h" className="text-lg font-bold">{t("stats.byStatus")}</h2>
        <table className="card mt-3 w-full max-w-md overflow-hidden text-sm">
          <tbody>
            {Object.entries(s.ordersByStatus).map(([k, v]) => (
              <tr key={k} className="border-b border-slate-100 last:border-0">
                <th scope="row" className="p-2 text-start font-normal">{ts(k as never)}</th>
                <td className="p-2 text-end font-semibold tabular-nums">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
