import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { listingDetail } from "@/lib/listings/queries";
import { getCurrentUser, isStaff } from "@/lib/auth/session";
import { formatTnd, priceVerdict, quote, toMillimes, toTnd } from "@/lib/money";
import { getFees } from "@/lib/settings";
import { SPEC_KEYS, type EvidenceItem } from "@/lib/catalog";
import { Gallery } from "@/components/listing/Gallery";
import { ConditionBadge, TestedBadge, VerdictBadge } from "@/components/listing/Badges";
import { SellerCard } from "@/components/SellerCard";
import { ListingSlots } from "./slots";
import { ActionButton } from "@/components/ActionButton";
import { moderateListingAction } from "@/app/admin/actions";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await listingDetail((await params).id);
  if (!l) return {};
  return {
    title: `${l.model.brand} ${l.model.name} — ${formatTnd(l.priceTnd)}`,
    description: l.description.slice(0, 160) || `${l.model.brand} ${l.model.name} · ${l.city}`,
    openGraph: { images: l.photos[0] ? [l.photos[0]] : [] },
  };
}

export default async function ListingPage({ params }: Props) {
  const { id } = await params;
  const [listing, user, locale, fees] = await Promise.all([listingDetail(id), getCurrentUser(), getLocale(), getFees()]);
  if (!listing) notFound();
  const isOwner = user?.id === listing.sellerId;
  if (listing.status === "DRAFT" && !isOwner && !isStaff(user)) notFound();
  if (listing.status === "REMOVED" && !isOwner && !isStaff(user)) notFound();

  const [t, tc, ts] = await Promise.all([getTranslations("listing"), getTranslations("categories"), getTranslations("specs")]);
  const title = `${listing.model.brand} ${listing.model.name}`;
  const v = priceVerdict(listing.priceTnd, listing.model.guidePriceTnd);
  const evidence = (listing.evidence as EvidenceItem[]) ?? [];
  const specs = (listing.model.specs ?? {}) as Record<string, string | number | boolean>;
  const specKeys = [...SPEC_KEYS[listing.model.category], ...Object.keys(specs).filter((k) => !SPEC_KEYS[listing.model.category].includes(k))].filter((k) => specs[k] != null);
  const q = quote(toMillimes(listing.priceTnd), "COURIER", fees);

  return (
    <div className="container-page py-6">
      <nav aria-label={t("breadcrumb")} className="text-sm text-slate-600">
        <Link href="/browse" className="inline-flex items-center hover:underline">{t("browse")}</Link> ›{" "}
        <Link href={`/browse?category=${listing.model.category}`} className="inline-flex items-center hover:underline">{tc(listing.model.category)}</Link>
      </nav>

      {listing.status !== "ACTIVE" && (
        <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900">{t(`statusBanner.${listing.status}`)}</p>
      )}

      <div className="mt-4 grid gap-6 md:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <Gallery photos={listing.photos} title={title} serialIndex={listing.serialPhotoIndex} />

          <section className="card p-4" aria-labelledby="specs-h">
            <h2 id="specs-h" className="font-bold">{t("specs")}</h2>
            <dl className="mt-3 divide-y divide-slate-100 text-sm">
              {specKeys.map((k) => (
                <div key={k} className="flex justify-between gap-4 py-2">
                  <dt className="text-slate-500">{ts.has(k) ? ts(k) : k}</dt>
                  <dd className="text-end font-medium">{String(specs[k])}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="card p-4" aria-labelledby="evidence-h">
            <div className="flex items-center justify-between gap-2">
              <h2 id="evidence-h" className="font-bold">{t("evidence")}</h2>
              {listing.tested && <TestedBadge />}
            </div>
            {evidence.length ? (
              <dl className="mt-3 space-y-2 text-sm">
                {evidence.map((e, i) => (
                  <div key={i} className="rounded-lg bg-slate-50 p-2">
                    <dt className="text-slate-500">{e.label}</dt>
                    <dd className="font-semibold">{e.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-2 text-sm text-slate-600">{t("noEvidence")}</p>
            )}
            {listing.testedRevokedAt && <p className="mt-2 text-sm text-amber-800">{t("testedRevoked")}</p>}
          </section>

          {(listing.usage || listing.description) && (
            <section className="card p-4" aria-labelledby="desc-h">
              <h2 id="desc-h" className="font-bold">{t("description")}</h2>
              {listing.usage && <p className="mt-2 text-sm"><span className="font-semibold">{t("usage")} : </span>{listing.usage}</p>}
              {listing.description && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{listing.description}</p>}
            </section>
          )}
        </div>

        <div className="space-y-4">
          <section className="card p-4">
            <h1 className="text-xl font-bold leading-tight">{title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <ConditionBadge condition={listing.condition} />
              {listing.tested && <TestedBadge />}
              <span className="text-sm text-slate-600">{listing.city}</span>
            </div>
            <p className="mt-4 text-3xl font-extrabold">{formatTnd(listing.priceTnd, locale)}</p>
            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm" data-testid="price-verdict">
              <div className="flex items-center gap-2">
                <VerdictBadge verdict={v.verdict} />
                <span className="text-slate-600">{t("guidePrice")} : <strong>{formatTnd(listing.model.guidePriceTnd, locale)}</strong></span>
              </div>
              {v.diffPct != null && (
                <p className="mt-1 text-slate-700">
                  {v.diffPct === 0 ? t("diffEqual") : v.diffPct > 0 ? t("diffAbove", { pct: v.diffPct }) : t("diffBelow", { pct: -v.diffPct })}
                </p>
              )}
            </div>
            <p className="mt-3 text-xs text-slate-600">
              {t("buyerPays", { fee: formatTnd(q.protectionFee / 1000, locale), shipping: formatTnd(toTnd(q.shipping), locale) })}
            </p>
            <ListingSlots listingId={listing.id} sellerId={listing.sellerId} status={listing.status} price={Number(listing.priceTnd)} user={user ? { id: user.id } : null} />
          </section>
          {isStaff(user) && !isOwner && (
            <section className="card border-slate-900 p-4" aria-labelledby="mod-h" data-testid="staff-panel">
              <h2 id="mod-h" className="font-semibold">{t("staffTitle")}</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {listing.tested && <ActionButton action={moderateListingAction.bind(null, listing.id, "REVOKE_TESTED")} testId="revoke-tested">{t("staffRevoke")}</ActionButton>}
                {listing.testedRevokedAt && <ActionButton action={moderateListingAction.bind(null, listing.id, "RESTORE_TESTED")}>{t("staffRestore")}</ActionButton>}
                {["ACTIVE", "DRAFT"].includes(listing.status) && <ActionButton action={moderateListingAction.bind(null, listing.id, "REMOVE")} className="btn-danger" confirm={t("staffConfirm")}>{t("staffRemove")}</ActionButton>}
              </div>
            </section>
          )}
          <SellerCard seller={listing.seller} />
          <section className="card p-4 text-sm text-slate-700">
            <h2 className="font-semibold">{t("protectionTitle")}</h2>
            <p className="mt-1">{t("protectionText")}</p>
            <Link href="/#escrow" className="mt-1 inline-flex items-center font-semibold text-brand-700 hover:underline">{t("learnMore")}</Link>
          </section>
        </div>
      </div>
    </div>
  );
}
