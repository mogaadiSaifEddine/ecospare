import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { getFees } from "@/lib/settings";
import { formatTnd, toMillimes } from "@/lib/money";
import { CheckoutForm } from "./CheckoutForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("checkout");
  return { title: t("title"), robots: { index: false } };
}

export default async function CheckoutPage({ params, searchParams }: { params: Promise<{ listingId: string }>; searchParams: Promise<{ offer?: string }> }) {
  const { listingId } = await params;
  const { offer: offerId } = await searchParams;
  const user = await requireUser(`/checkout/${listingId}`);
  const [listing, fees, t, locale] = await Promise.all([
    prisma.listing.findUnique({ where: { id: listingId }, include: { model: true, seller: { select: { name: true, city: true } } } }),
    getFees(),
    getTranslations("checkout"),
    getLocale(),
  ]);
  if (!listing) notFound();

  let price = toMillimes(listing.priceTnd);
  let validOffer: string | undefined;
  if (offerId) {
    const offer = await prisma.offer.findUnique({ where: { id: offerId } });
    if (offer && offer.buyerId === user.id && offer.listingId === listing.id && offer.status === "ACCEPTED" && offer.expiresAt > new Date()) {
      price = toMillimes(offer.amountTnd);
      validOffer = offer.id;
    }
  }

  const unavailable = listing.status !== "ACTIVE" || listing.sellerId === user.id;
  return (
    <div className="container-page max-w-3xl py-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <div className="card mt-4 flex gap-3 p-3">
        <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-slate-100">
          {listing.photos[0] && <Image src={listing.photos[0]} alt="" fill sizes="112px" className="object-cover" />}
        </div>
        <div>
          <Link href={`/listing/${listing.id}`} className="inline-flex items-center font-semibold hover:underline">{listing.model.brand} {listing.model.name}</Link>
          <p className="text-sm text-slate-600">{t("soldBy", { name: listing.seller.name ?? "—", city: listing.city })}</p>
          <p className="font-bold">
            {formatTnd(price / 1000, locale)}
            {validOffer && <span className="badge ms-2 bg-brand-100 text-brand-900">{t("offerPrice")}</span>}
          </p>
        </div>
      </div>
      {unavailable ? (
        <p role="alert" className="card mt-4 p-4 text-amber-900">{listing.sellerId === user.id ? t("ownListing") : t("unavailable")}</p>
      ) : (
        <CheckoutForm listingId={listing.id} offerId={validOffer} itemMillimes={price} fees={fees} sellerCity={listing.city} defaultPhone={user.phone ?? ""} />
      )}
    </div>
  );
}
