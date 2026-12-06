import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { CATEGORIES, CITIES, CONDITIONS } from "@/lib/catalog";
import { searchService, SORTS } from "@/lib/search";
import { listingsByIds } from "@/lib/listings/queries";
import { browseQueryString, parseBrowseParams } from "@/lib/validation/browse";
import { ListingCard } from "@/components/listing/ListingCard";
import { Pagination } from "@/components/Pagination";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("browse");
  return { title: t("title") };
}

export default async function BrowsePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = parseBrowseParams(await searchParams);
  const [t, tc, tcond, result, brands] = await Promise.all([
    getTranslations("browse"),
    getTranslations("categories"),
    getTranslations("conditions"),
    searchService().searchListings({ ...params, pageSize: 12 }),
    prisma.catalogModel.findMany({
      where: params.category ? { category: params.category } : {},
      distinct: ["brand"],
      select: { brand: true },
      orderBy: { brand: "asc" },
    }),
  ]);
  const listings = await listingsByIds(result.ids);
  const filters = (
    <form action="/browse" className="space-y-4" aria-label={t("filters")}>
      {params.q && <input type="hidden" name="q" value={params.q} />}
      <input type="hidden" name="sort" value={params.sort} />
      <div>
        <label htmlFor="f-category" className="label">{t("category")}</label>
        <select id="f-category" name="category" defaultValue={params.category ?? ""} className="input">
          <option value="">{t("all")}</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{tc(c)}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="f-brand" className="label">{t("brand")}</label>
        <select id="f-brand" name="brand" defaultValue={params.brand ?? ""} className="input">
          <option value="">{t("all")}</option>
          {brands.map((b) => <option key={b.brand} value={b.brand}>{b.brand}</option>)}
        </select>
      </div>
      <fieldset>
        <legend className="label">{t("condition")}</legend>
        <div className="space-y-1">
          {CONDITIONS.map((c) => (
            <label key={c} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="condition" value={c} defaultChecked={params.conditions?.includes(c)} />
              {tcond(c)}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="f-city" className="label">{t("city")}</label>
        <select id="f-city" name="city" defaultValue={params.city ?? ""} className="input">
          <option value="">{t("allCities")}</option>
          {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <fieldset>
        <legend className="label">{t("price")}</legend>
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="f-min">{t("min")}</label>
          <input id="f-min" name="min" type="number" inputMode="decimal" min={0} placeholder={t("min")} defaultValue={params.minPrice} className="input" />
          <label className="sr-only" htmlFor="f-max">{t("max")}</label>
          <input id="f-max" name="max" type="number" inputMode="decimal" min={0} placeholder={t("max")} defaultValue={params.maxPrice} className="input" />
        </div>
      </fieldset>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="tested" value="1" defaultChecked={params.testedOnly} />
        {t("testedOnly")}
      </label>
      <div className="flex gap-2">
        <button className="btn-primary flex-1">{t("apply")}</button>
        <Link href={params.q ? `/browse?q=${encodeURIComponent(params.q)}` : "/browse"} className="btn-secondary">{t("reset")}</Link>
      </div>
    </form>
  );

  return (
    <div className="container-page py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{params.q ? t("resultsFor", { q: params.q }) : params.category ? tc(params.category) : t("title")}</h1>
          <p className="text-sm text-slate-600" role="status">{t("count", { count: result.total })}</p>
        </div>
        <form action="/browse" className="flex items-end gap-2">
          {Object.entries({ q: params.q, category: params.category, brand: params.brand, city: params.city, min: params.minPrice, max: params.maxPrice, tested: params.testedOnly ? "1" : undefined })
            .filter(([, v]) => v != null && v !== "")
            .map(([k, v]) => <input key={k} type="hidden" name={k} value={String(v)} />)}
          {params.conditions?.map((c) => <input key={c} type="hidden" name="condition" value={c} />)}
          <div>
            <label htmlFor="sort" className="label">{t("sort")}</label>
            <select id="sort" name="sort" defaultValue={params.sort} className="input">
              {SORTS.map((s) => <option key={s} value={s}>{t(`sorts.${s}`)}</option>)}
            </select>
          </div>
          <button className="btn-secondary">{t("apply")}</button>
        </form>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-[16rem_1fr]">
        <aside>
          <details className="card p-4 md:hidden">
            <summary className="cursor-pointer font-semibold">{t("filters")}</summary>
            <div className="mt-4">{filters}</div>
          </details>
          <div className="card hidden p-4 md:block">{filters}</div>
        </aside>
        <section aria-label={t("results")}>
          {listings.length ? (
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {listings.map((l, i) => (
                <li key={l.id} className="flex"><div className="w-full"><ListingCard listing={l} priority={i < 3} /></div></li>
              ))}
            </ul>
          ) : (
            <div className="card p-8 text-center text-slate-600">
              <p className="font-semibold">{t("empty")}</p>
              <p className="mt-1 text-sm">{t("emptyHint")}</p>
            </div>
          )}
          <Pagination page={result.page} pageCount={result.pageCount} hrefFor={(p) => `/browse${browseQueryString(params, { page: p })}`} />
        </section>
      </div>
    </div>
  );
}
