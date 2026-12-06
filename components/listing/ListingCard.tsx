import Image from "next/image";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { formatTnd, priceVerdict } from "@/lib/money";
import type { ListingCardData } from "@/lib/listings/queries";
import { ConditionBadge, TestedBadge, VerdictBadge } from "./Badges";

export function ListingCard({ listing, priority = false }: { listing: ListingCardData; priority?: boolean }) {
  const locale = useLocale();
  const t = useTranslations("listing");
  const { verdict } = priceVerdict(listing.priceTnd, listing.model.guidePriceTnd);
  return (
    <article className="card group relative flex flex-col overflow-hidden">
      <div className="relative aspect-[4/3] bg-slate-100">
        {listing.photos[0] && (
          <Image
            src={listing.photos[0]}
            alt=""
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-cover transition-transform group-hover:scale-[1.02]"
            priority={priority}
          />
        )}
        {listing.tested && (
          <span className="absolute start-2 top-2">
            <TestedBadge />
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug">
          <Link href={`/listing/${listing.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {listing.model.brand} {listing.model.name}
          </Link>
        </h3>
        <div className="flex flex-wrap items-center gap-1">
          <ConditionBadge condition={listing.condition} />
          <VerdictBadge verdict={verdict} />
        </div>
        <p className="mt-auto pt-1 text-lg font-bold text-slate-900">{formatTnd(listing.priceTnd, locale)}</p>
        <p className="text-xs text-slate-500">
          {listing.city} · {t("guide")} {formatTnd(listing.model.guidePriceTnd, locale)}
        </p>
      </div>
    </article>
  );
}
