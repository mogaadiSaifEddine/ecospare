import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { threadsForUser } from "@/lib/chat/service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages");
  return { title: t("title") };
}

export default async function MessagesPage() {
  const user = await requireUser("/messages");
  const [t, f, threads] = await Promise.all([getTranslations("messages"), getFormatter(), threadsForUser(user.id)]);
  return (
    <div className="container-page max-w-3xl py-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      {threads.length === 0 ? (
        <p className="card mt-6 p-6 text-center text-slate-600">{t("empty")}</p>
      ) : (
        <ul className="card mt-6 divide-y divide-slate-100">
          {threads.map((th) => {
            const other = th.buyerId === user.id ? th.seller : th.buyer;
            const last = th.messages[0];
            return (
              <li key={th.id} className="relative p-4 hover:bg-slate-50">
                <div className="flex items-baseline justify-between gap-2">
                  <Link href={`/messages/${th.id}`} className="font-semibold after:absolute after:inset-0">{other.name ?? "—"}</Link>
                  {last && <span className="shrink-0 text-xs text-slate-500">{f.relativeTime(last.createdAt)}</span>}
                </div>
                <p className="text-sm text-slate-600">{th.listing.model.brand} {th.listing.model.name} · {th.buyerId === user.id ? t("asBuyer") : t("asSeller")}</p>
                {last && <p className="mt-1 truncate text-sm text-slate-800">{last.senderId === user.id ? `${t("you")} : ` : ""}{last.body}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
