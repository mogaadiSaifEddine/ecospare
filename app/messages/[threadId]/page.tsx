import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { getThreadForUser } from "@/lib/chat/service";
import { formatTnd } from "@/lib/money";
import { Composer } from "./Composer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages");
  return { title: t("title"), robots: { index: false } };
}

export default async function ThreadPage({ params }: { params: Promise<{ threadId: string }> }) {
  const { threadId } = await params;
  const user = await requireUser(`/messages/${threadId}`);
  const thread = await getThreadForUser(user, threadId);
  if (!thread) notFound();
  const [t, f, locale] = await Promise.all([getTranslations("messages"), getFormatter(), getLocale()]);
  const isParticipant = thread.buyerId === user.id || thread.sellerId === user.id;
  const other = thread.buyerId === user.id ? thread.seller : thread.buyer;
  return (
    <div className="container-page flex max-w-3xl flex-col py-4">
      <div className="card flex items-center justify-between gap-3 p-3">
        <div className="min-w-0">
          <Link href="/messages" className="inline-flex items-center text-sm text-slate-600 hover:underline">← {t("title")}</Link>
          <h1 className="truncate font-bold">{other.name ?? "—"}</h1>
          <Link href={`/listing/${thread.listingId}`} className="inline-flex items-center truncate text-sm text-brand-700 hover:underline">
            {thread.listing.model.brand} {thread.listing.model.name} · {formatTnd(thread.listing.priceTnd, locale)}
          </Link>
        </div>
      </div>
      <p className="mt-3 rounded-xl bg-brand-50 p-3 text-xs text-brand-900">{t("safety")}</p>
      <ol className="mt-3 flex flex-col gap-2" aria-label={t("conversation")} aria-live="polite">
        {thread.messages.map((m) => {
          const mine = m.senderId === user.id;
          return (
            <li key={m.id} className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${mine ? "self-end bg-brand-600 text-white" : "self-start border border-slate-200 bg-white"}`}>
              <p className="whitespace-pre-line break-words">{m.body}</p>
              <p className={`mt-1 text-[11px] ${mine ? "text-brand-100" : "text-slate-500"}`}>
                <span className="sr-only">{mine ? t("you") : other.name} · </span>
                {f.dateTime(m.createdAt, { dateStyle: "short", timeStyle: "short" })}
                {m.flagged && ` · ${t("maskedNote")}`}
              </p>
            </li>
          );
        })}
      </ol>
      {isParticipant && <Composer threadId={thread.id} />}
    </div>
  );
}
