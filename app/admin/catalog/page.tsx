import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";
import { formatTnd } from "@/lib/money";
import { CatalogForm } from "./CatalogForm";

export default async function CatalogPage() {
  await requireRole(["ADMIN"]);
  const [t, tc, locale] = await Promise.all([getTranslations("admin"), getTranslations("categories"), getLocale()]);
  const models = await prisma.catalogModel.findMany({ orderBy: [{ category: "asc" }, { brand: "asc" }, { name: "asc" }], include: { _count: { select: { listings: true } } } });
  return (
    <div className="space-y-6">
      <section className="card p-4" aria-labelledby="new-h">
        <h2 id="new-h" className="text-lg font-bold">{t("catalog.new")}</h2>
        <CatalogForm />
      </section>
      <section aria-labelledby="models-h">
        <h2 id="models-h" className="text-lg font-bold">{t("catalog.models", { count: models.length })}</h2>
        <ul className="mt-3 space-y-2">
          {models.map((m) => (
            <li key={m.id} className="card">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3">
                  <span><span className="badge me-2 bg-slate-100 text-slate-800">{tc(m.category)}</span><strong>{m.brand} {m.name}</strong></span>
                  <span className="text-sm text-slate-600">{t("catalog.guide")} {formatTnd(m.guidePriceTnd, locale)} · {t("catalog.listings", { count: m._count.listings })}</span>
                </summary>
                <div className="border-t border-slate-100 p-3">
                  <CatalogForm model={{ id: m.id, category: m.category, brand: m.brand, name: m.name, guidePriceTnd: Number(m.guidePriceTnd), specs: JSON.stringify(m.specs, null, 2) }} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
