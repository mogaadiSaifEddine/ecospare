import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CATEGORIES } from "@/lib/catalog";

export default async function Home() {
  const [t, tc] = await Promise.all([getTranslations("home"), getTranslations("categories")]);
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
      <section className="container-page py-8">
        <h2 className="text-xl font-bold">{t("categories")}</h2>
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
    </>
  );
}
