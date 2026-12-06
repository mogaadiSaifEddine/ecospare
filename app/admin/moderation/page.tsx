import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { ActionButton } from "@/components/ActionButton";
import { moderateListingAction, reviewMessageAction, setBannedAction } from "../actions";
import { getCurrentUser, isAdmin } from "@/lib/auth/session";

export default async function ModerationPage() {
  const [t, f, me] = await Promise.all([getTranslations("admin"), getFormatter(), getCurrentUser()]);
  const [messages, reports] = await Promise.all([
    prisma.message.findMany({
      where: { flagged: true, reviewedAt: null },
      include: { sender: { select: { id: true, name: true, email: true } }, thread: { include: { listing: { include: { model: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.listing.findMany({
      where: { reports: { some: { status: "OPEN" } } },
      include: { model: true, seller: { select: { id: true, name: true } }, reports: { where: { status: "OPEN" }, include: { reporter: { select: { name: true } } } } },
      take: 50,
    }),
  ]);
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section aria-labelledby="flagged-h">
        <h2 id="flagged-h" className="text-lg font-bold">{t("moderation.messages", { count: messages.length })}</h2>
        {messages.length === 0 && <p className="mt-2 text-slate-600">{t("empty")}</p>}
        <ul className="mt-3 space-y-3">
          {messages.map((m) => (
            <li key={m.id} className="card p-4" data-testid="flagged-message">
              <p className="text-xs text-slate-500">{m.sender.name} ({m.sender.email}) · {f.dateTime(m.createdAt, { dateStyle: "short", timeStyle: "short" })}</p>
              <p className="mt-1 rounded-lg bg-slate-50 p-2 text-sm">{m.body}</p>
              <p className="mt-1 text-xs"><Link href={`/messages/${m.threadId}`} className="inline-flex items-center text-brand-700 hover:underline">{t("moderation.openThread")} · {m.thread.listing.model.name}</Link></p>
              <div className="mt-2 flex flex-wrap gap-2">
                <ActionButton action={reviewMessageAction.bind(null, m.id)} className="btn-secondary">{t("moderation.markReviewed")}</ActionButton>
                {isAdmin(me) && <ActionButton action={setBannedAction.bind(null, m.sender.id, true)} className="btn-ghost text-red-700" confirm={t("confirm")}>{t("users.ban")}</ActionButton>}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="reports-h">
        <h2 id="reports-h" className="text-lg font-bold">{t("moderation.reports", { count: reports.length })}</h2>
        {reports.length === 0 && <p className="mt-2 text-slate-600">{t("empty")}</p>}
        <ul className="mt-3 space-y-3">
          {reports.map((l) => (
            <li key={l.id} className="card p-4">
              <Link href={`/listing/${l.id}`} className="inline-flex items-center font-semibold hover:underline">{l.model.brand} {l.model.name}</Link>
              <p className="text-xs text-slate-500">{l.seller.name} · {l.status}{l.tested ? " · Tested" : ""}</p>
              <ul className="mt-2 space-y-1 text-sm">
                {l.reports.map((r) => <li key={r.id} className="rounded-lg bg-slate-50 p-2">“{r.reason}” — {r.reporter.name}</li>)}
              </ul>
              <div className="mt-2 flex flex-wrap gap-2">
                <ActionButton action={moderateListingAction.bind(null, l.id, "DISMISS")}>{t("moderation.dismiss")}</ActionButton>
                {l.tested && <ActionButton action={moderateListingAction.bind(null, l.id, "REVOKE_TESTED")}>{t("moderation.revokeTested")}</ActionButton>}
                {l.testedRevokedAt && <ActionButton action={moderateListingAction.bind(null, l.id, "RESTORE_TESTED")}>{t("moderation.restoreTested")}</ActionButton>}
                {["ACTIVE", "DRAFT"].includes(l.status) && <ActionButton action={moderateListingAction.bind(null, l.id, "REMOVE")} className="btn-danger" confirm={t("confirm")}>{t("moderation.remove")}</ActionButton>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
