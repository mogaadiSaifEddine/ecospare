import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { listingCardInclude } from "@/lib/listings/queries";
import { ListingCard } from "@/components/listing/ListingCard";
import { Stars, VerifiedBadge } from "@/components/listing/Badges";

type Props = { params: Promise<{ id: string }> };

async function load(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, city: true, verifiedAt: true, phoneVerifiedAt: true, ratingAvg: true, ratingCount: true, completedSales: true, createdAt: true, bannedAt: true },
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const u = await load((await params).id);
  return u ? { title: u.name ?? "Profil" } : {};
}

export default async function ProfilePage({ params }: Props) {
  const { id } = await params;
  const user = await load(id);
  if (!user || user.bannedAt) notFound();
  const [t, f, reviews, listings] = await Promise.all([
    getTranslations("profile"),
    getFormatter(),
    prisma.review.findMany({ where: { targetId: id }, include: { author: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.listing.findMany({ where: { sellerId: id, status: "ACTIVE" }, include: listingCardInclude, orderBy: { publishedAt: "desc" }, take: 12 }),
  ]);
  return (
    <div className="container-page max-w-5xl py-6">
      <section className="card flex flex-wrap items-center gap-4 p-5">
        <span aria-hidden="true" className="grid size-16 place-items-center rounded-full bg-brand-100 text-2xl font-bold text-brand-800">{(user.name ?? "?").charAt(0).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">{user.name ?? "—"}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <Stars value={Number(user.ratingAvg)} count={user.ratingCount} />
            {user.verifiedAt && <VerifiedBadge />}
            {user.phoneVerifiedAt && <span className="badge bg-slate-100 text-slate-800">{t("phoneVerified")}</span>}
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-4 text-center text-sm">
          <div><dt className="text-slate-500">{t("sales")}</dt><dd className="text-lg font-bold">{user.completedSales}</dd></div>
          <div><dt className="text-slate-500">{t("city")}</dt><dd className="text-lg font-bold">{user.city ?? "—"}</dd></div>
          <div><dt className="text-slate-500">{t("since")}</dt><dd className="text-lg font-bold">{f.dateTime(user.createdAt, { year: "numeric" })}</dd></div>
        </dl>
      </section>

      <section className="mt-6" aria-labelledby="listings-h">
        <h2 id="listings-h" className="text-xl font-bold">{t("listings", { count: listings.length })}</h2>
        {listings.length ? (
          <ul className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">{listings.map((l) => <li key={l.id}><ListingCard listing={l} /></li>)}</ul>
        ) : (
          <p className="mt-2 text-slate-600">{t("noListings")}</p>
        )}
      </section>

      <section className="mt-8" aria-labelledby="reviews-h">
        <h2 id="reviews-h" className="text-xl font-bold">{t("reviews", { count: reviews.length })}</h2>
        {reviews.length ? (
          <ul className="mt-3 space-y-3">
            {reviews.map((r) => (
              <li key={r.id} className="card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-amber-500" aria-label={t("starsAria", { n: r.stars })}>{"★".repeat(r.stars)}<span className="text-slate-300">{"★".repeat(5 - r.stars)}</span></span>
                  <span className="text-xs text-slate-500">{f.dateTime(r.createdAt, { dateStyle: "medium" })}</span>
                </div>
                {r.text && <p className="mt-1 text-sm">{r.text}</p>}
                <p className="mt-1 text-xs text-slate-500">— {r.author.name ?? "—"}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-slate-600">{t("noReviews")}</p>
        )}
      </section>
    </div>
  );
}
