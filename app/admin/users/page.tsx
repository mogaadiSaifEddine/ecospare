import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, isAdmin } from "@/lib/auth/session";
import { ActionButton } from "@/components/ActionButton";
import { reviewIdAction, setBannedAction, setRoleAction } from "../actions";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q?.trim().slice(0, 100) ?? "";
  const [t, f, me] = await Promise.all([getTranslations("admin"), getFormatter(), getCurrentUser()]);
  const [pending, users] = await Promise.all([
    prisma.user.findMany({ where: { idVerificationStatus: "PENDING" }, orderBy: { createdAt: "asc" } }),
    prisma.user.findMany({
      where: q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] } : {},
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);
  const admin = isAdmin(me);
  return (
    <div className="space-y-8">
      <section aria-labelledby="ids-h">
        <h2 id="ids-h" className="text-lg font-bold">{t("users.pendingIds", { count: pending.length })}</h2>
        {pending.length === 0 && <p className="mt-2 text-slate-600">{t("empty")}</p>}
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {pending.map((u) => (
            <li key={u.id} className="card p-4">
              <p className="font-semibold">{u.name} <span className="text-sm font-normal text-slate-500">{u.email}</span></p>
              <p className="text-xs text-slate-500">{u.city} · {t("users.joined", { date: f.dateTime(u.createdAt, { dateStyle: "medium" }) })}</p>
              {/* Private document streamed by a staff-only route (not optimisable by next/image). */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/admin/id-document/${u.id}`} alt={t("users.idDocument", { name: u.name ?? "" })} className="mt-2 max-h-56 w-full rounded-lg bg-slate-100 object-contain" />
              <div className="mt-2 flex gap-2">
                <ActionButton action={reviewIdAction.bind(null, u.id, true)} className="btn-primary">{t("users.approve")}</ActionButton>
                <ActionButton action={reviewIdAction.bind(null, u.id, false)} className="btn-secondary">{t("users.reject")}</ActionButton>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="all-h">
        <h2 id="all-h" className="text-lg font-bold">{t("users.title")}</h2>
        <form className="mt-2 flex max-w-md gap-2" role="search">
          <label htmlFor="user-q" className="sr-only">{t("users.search")}</label>
          <input id="user-q" name="q" defaultValue={q} placeholder={t("users.search")} className="input" />
          <button className="btn-secondary">{t("users.searchBtn")}</button>
        </form>
        <div className="card mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="p-2 text-start">{t("users.user")}</th><th className="p-2 text-start">{t("users.role")}</th><th className="p-2 text-start">{t("users.status")}</th><th className="p-2 text-start">{t("users.sales")}</th><th className="p-2 text-start">{t("users.actions")}</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-slate-100 align-top">
                  <td className="p-2"><Link href={`/u/${u.id}`} className="font-medium hover:underline">{u.name ?? "—"}</Link><br /><span className="text-xs text-slate-500">{u.email}</span></td>
                  <td className="p-2">{u.role}</td>
                  <td className="p-2 text-xs">
                    {u.bannedAt ? <span className="badge bg-red-100 text-red-900">{t("users.banned")}</span> : u.verifiedAt ? <span className="badge bg-sky-100 text-sky-900">{t("users.verified")}</span> : u.idVerificationStatus}
                  </td>
                  <td className="p-2 tabular-nums">{u.completedSales}</td>
                  <td className="p-2">
                    {admin && u.id !== me?.id && (
                      <div className="flex flex-wrap gap-1">
                        {(["USER", "MODERATOR", "ADMIN"] as const).filter((r) => r !== u.role).map((r) => (
                          <ActionButton key={r} action={setRoleAction.bind(null, u.id, r)} className="btn-ghost px-2 text-xs" confirm={t("confirm")}>→ {r}</ActionButton>
                        ))}
                        <ActionButton action={setBannedAction.bind(null, u.id, !u.bannedAt)} className="btn-ghost px-2 text-xs text-red-700" confirm={t("confirm")}>{u.bannedAt ? t("users.unban") : t("users.ban")}</ActionButton>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
