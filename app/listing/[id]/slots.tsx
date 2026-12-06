import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import type { ListingStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatTnd } from "@/lib/money";
import { myOfferForListing, offersForListing, MIN_OFFER_RATIO } from "@/lib/trust/offers";
import { ContactForm, OfferForm, OwnerOfferButtons, ReportButton } from "./SlotsClient";

/** Action area of the listing page: buy, offers, chat, report (buyer) / offers and edit (seller). */
export async function ListingSlots({ listingId, sellerId, status, price, user }: { listingId: string; sellerId: string; status: ListingStatus; price: number; user: { id: string } | null }) {
  const [t, locale, f] = await Promise.all([getTranslations("listing"), getLocale(), getFormatter()]);
  const isOwner = user?.id === sellerId;

  if (isOwner) {
    const offers = status === "ACTIVE" ? await offersForListing(listingId) : [];
    return (
      <div className="mt-4 space-y-3">
        {offers.length > 0 && (
          <div className="rounded-xl border border-slate-200 p-3" data-testid="owner-offers">
            <h2 className="font-semibold">{t("offersReceived", { count: offers.length })}</h2>
            <ul className="mt-2 space-y-2">
              {offers.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    <strong>{formatTnd(o.amountTnd, locale)}</strong> · {o.buyer.name ?? "—"}
                    <span className="block text-xs text-slate-500">{o.status === "ACCEPTED" ? t("offerAcceptedUntil", { date: f.dateTime(o.expiresAt, { dateStyle: "short", timeStyle: "short" }) }) : t("offerExpires", { date: f.dateTime(o.expiresAt, { dateStyle: "short", timeStyle: "short" }) })}</span>
                  </span>
                  {o.status === "PENDING" && <OwnerOfferButtons offerId={o.id} />}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-col gap-2">
          {["DRAFT", "ACTIVE"].includes(status) && <Link href={`/listings/${listingId}/edit`} className="btn-secondary">{t("edit")}</Link>}
          <Link href="/my-listings" className="btn-ghost">{t("manage")}</Link>
        </div>
      </div>
    );
  }

  if (!user) {
    return status === "ACTIVE" ? (
      <div className="mt-4 flex flex-col gap-2">
        <Link href={`/checkout/${listingId}`} className="btn-primary text-base" data-testid="buy-button">{t("buy")}</Link>
        <Link href={`/login?next=/listing/${listingId}`} className="btn-secondary">{t("loginToContact")}</Link>
      </div>
    ) : null;
  }

  const [offer, thread] = await Promise.all([
    myOfferForListing(user.id, listingId),
    prisma.thread.findUnique({ where: { listingId_buyerId: { listingId, buyerId: user.id } }, select: { id: true } }),
  ]);
  const acceptedOffer = offer?.status === "ACCEPTED" && offer.expiresAt > new Date() ? offer : null;
  const pendingOffer = offer?.status === "PENDING" && offer.expiresAt > new Date() ? offer : null;

  return (
    <div className="mt-4 space-y-3">
      {status === "ACTIVE" && (
        <>
          {acceptedOffer ? (
            <Link href={`/checkout/${listingId}?offer=${acceptedOffer.id}`} className="btn-primary w-full text-base" data-testid="buy-offer-button">
              {t("buyAtOffer", { price: formatTnd(acceptedOffer.amountTnd, locale) })}
            </Link>
          ) : (
            <Link href={`/checkout/${listingId}`} className="btn-primary w-full text-base" data-testid="buy-button">{t("buy")}</Link>
          )}
          {pendingOffer && <p className="rounded-xl bg-slate-50 p-2 text-sm" data-testid="my-offer">{t("offerPending", { price: formatTnd(pendingOffer.amountTnd, locale) })}</p>}
          {offer?.status === "DECLINED" && <p className="rounded-xl bg-slate-50 p-2 text-sm">{t("offerDeclined")}</p>}
          {!acceptedOffer && <OfferForm listingId={listingId} min={Math.ceil(price * MIN_OFFER_RATIO)} max={price} />}
        </>
      )}
      {thread ? (
        <Link href={`/messages/${thread.id}`} className="btn-secondary w-full">{t("openConversation")}</Link>
      ) : (
        status !== "REMOVED" && <ContactForm listingId={listingId} />
      )}
      <ReportButton listingId={listingId} />
    </div>
  );
}
