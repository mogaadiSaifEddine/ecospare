import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { formatTnd } from "@/lib/money";
import { StatusButtons } from "./StatusButtons";
import { TestedBadge } from "@/components/listing/Badges";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("myListings");
  return { title: t("title") };
}

const statusColor: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-800",
  ACTIVE: "bg-brand-100 text-brand-900",
  RESERVED: "bg-amber-100 text-amber-900",
  SOLD: "bg-sky-100 text-sky-900",
  REMOVED: "bg-red-100 text-red-900",
};

export default async function MyListingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const user = await requireUser("/my-listings");
  const [t, ts, locale, sp] = await Promise.all([getTranslations("myListings"), getTranslations("listingStatus"), getLocale(), searchParams]);
  const listings = await prisma.listing.findMany({ where: { sellerId: user.id }, include: { model: true }, orderBy: { createdAt: "desc" } });
  return (
    <div className="container-page max-w-4xl py-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <Link href="/sell" className="btn-primary">{t("new")}</Link>
      </div>
      {sp.saved && <p role="status" className="mt-4 rounded-xl bg-brand-50 p-3 text-sm text-brand-900">{t("saved")}</p>}
      {listings.length === 0 ? (
        <p className="card mt-6 p-6 text-center text-slate-600">{t("empty")}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {listings.map((l) => (
            <li key={l.id} className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
              <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                {l.photos[0] && <Image src={l.photos[0]} alt="" fill sizes="112px" className="object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <Link href={`/listing/${l.id}`} className="inline-flex items-center font-semibold hover:underline">{l.model.brand} {l.model.name}</Link>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                  <span className={`badge ${statusColor[l.status]}`}>{ts(l.status)}</span>
                  {l.tested && <TestedBadge />}
                  <span className="font-semibold">{formatTnd(l.priceTnd, locale)}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {["DRAFT", "ACTIVE"].includes(l.status) && <Link href={`/listings/${l.id}/edit`} className="btn-secondary">{t("edit")}</Link>}
                <StatusButtons id={l.id} status={l.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
