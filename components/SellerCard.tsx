import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Stars, VerifiedBadge } from "./listing/Badges";

export type SellerCardData = {
  id: string;
  name: string | null;
  city: string | null;
  verifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  ratingAvg: { toString(): string } | number;
  ratingCount: number;
  completedSales: number;
  createdAt: Date;
};

export function SellerCard({ seller }: { seller: SellerCardData }) {
  const t = useTranslations("seller");
  const f = useFormatter();
  return (
    <section className="card p-4" aria-labelledby="seller-heading">
      <h2 id="seller-heading" className="text-sm font-semibold uppercase tracking-wide text-slate-500">{t("title")}</h2>
      <div className="mt-2 flex items-center gap-3">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-brand-100 text-lg font-bold text-brand-800">
          {(seller.name ?? "?").charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <Link href={`/u/${seller.id}`} className="inline-flex items-center font-semibold hover:underline">{seller.name ?? t("anonymous")}</Link>
          <div className="flex flex-wrap items-center gap-2">
            <Stars value={Number(seller.ratingAvg)} count={seller.ratingCount} />
            {seller.verifiedAt && <VerifiedBadge />}
          </div>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div><dt className="text-slate-500">{t("sales")}</dt><dd className="font-semibold">{seller.completedSales}</dd></div>
        <div><dt className="text-slate-500">{t("city")}</dt><dd className="font-semibold">{seller.city ?? "—"}</dd></div>
        <div className="col-span-2"><dt className="text-slate-500">{t("memberSince")}</dt><dd className="font-semibold">{f.dateTime(seller.createdAt, { month: "long", year: "numeric" })}</dd></div>
      </dl>
      {seller.completedSales < 3 && <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{t("newSeller")}</p>}
    </section>
  );
}
