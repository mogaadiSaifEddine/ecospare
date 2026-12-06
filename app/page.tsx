import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CATEGORIES } from "@/lib/catalog";
import { latestListings } from "@/lib/listings/queries";
import { ListingCard } from "@/components/listing/ListingCard";

const STEPS = [
  { n: 1, icon: "M3 7h18v10H3zM3 11h18" },
  { n: 2, icon: "M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 100-4 2 2 0 000 4zM18 19a2 2 0 100-4 2 2 0 000 4z" },
  { n: 3, icon: "M12 8v4l3 2M12 21a9 9 0 110-18 9 9 0 010 18z" },
  { n: 4, icon: "M5 13l4 4L19 7" },
] as const;

export default async function Home() {
  const [t, tc, latest] = await Promise.all([getTranslations("home"), getTranslations("categories"), latestListings(8)]);
  return (
    <>
      <section className="bg-gradient-to-br from-brand-900 to-brand-600 text-white">
        <div className="container-page py-12 md:py-20">
          <h1 className="max-w-2xl text-3xl font-extrabold leading-tight md:text-5xl">{t("heroTitle")}</h1>
          <p className="mt-4 max-w-xl text-lg text-brand-50">{t("heroText")}</p>
          <form action="/browse" role="search" className="mt-6 flex max-w-xl gap-2">
            <label htmlFor="hero-q" className="sr-only">{t("searchCta")}</label>
            <input id="hero-q" name="q" type="search" className="input" placeholder="RTX 3060, Ryzen 5 5600…" />
            <button className="btn bg-white text-brand-800 hover:bg-brand-50">{t("searchCta")}</button>
          </form>
        </div>
      </section>

      <section className="container-page py-8" aria-labelledby="cat-h">
        <h2 id="cat-h" className="text-xl font-bold">{t("categories")}</h2>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {CATEGORIES.map((c) => (
            <li key={c}>
              <Link href={`/browse?category=${c}`} className="card flex min-h-16 items-center justify-center p-3 text-center text-sm font-semibold hover:border-brand-500">
                {tc(c)}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="container-page py-4" aria-labelledby="latest-h">
        <div className="flex items-end justify-between">
          <h2 id="latest-h" className="text-xl font-bold">{t("latest")}</h2>
          <Link href="/browse" className="inline-flex items-center text-sm font-semibold text-brand-700 hover:underline">{t("seeAll")} →</Link>
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {latest.map((l, i) => (
            <li key={l.id}><ListingCard listing={l} priority={i < 2} /></li>
          ))}
        </ul>
      </section>

      <section id="escrow" className="container-page scroll-mt-20 py-10" aria-labelledby="escrow-h">
        <h2 id="escrow-h" className="text-xl font-bold">{t("escrowTitle")}</h2>
        <ol className="mt-4 grid gap-3 md:grid-cols-4">
          {STEPS.map((s) => (
            <li key={s.n} className="card p-4">
              <div className="flex items-center gap-2">
                <span className="grid size-9 place-items-center rounded-full bg-brand-100 text-brand-800">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={s.icon} /></svg>
                </span>
                <h3 className="font-semibold">{s.n}. {t(`step${s.n}Title`)}</h3>
              </div>
              <p className="mt-2 text-sm text-slate-600">{t(`step${s.n}Text`)}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
