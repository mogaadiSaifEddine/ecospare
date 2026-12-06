"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CATEGORIES } from "@/lib/catalog";
import { saveCatalogModelAction } from "../actions";

type M = { id: string; category: string; brand: string; name: string; guidePriceTnd: number; specs: string };

export function CatalogForm({ model }: { model?: M }) {
  const t = useTranslations("admin");
  const tc = useTranslations("categories");
  const terr = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const p = model?.id ?? "new";
  return (
    <form
      className="mt-2 grid gap-3 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          const r = await saveCatalogModelAction(model?.id ?? null, fd);
          if (!r.ok) setMsg({ ok: false, text: terr.has(r.error) ? terr(r.error) : terr("UNKNOWN") });
          else {
            setMsg({ ok: true, text: t("saved") });
            if (!model) form.reset();
            router.refresh();
          }
        });
      }}
    >
      <div>
        <label htmlFor={`cat-${p}`} className="label">{t("catalog.category")}</label>
        <select id={`cat-${p}`} name="category" defaultValue={model?.category ?? "GPU"} className="input">
          {CATEGORIES.map((c) => <option key={c} value={c}>{tc(c)}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`brand-${p}`} className="label">{t("catalog.brand")}</label>
        <input id={`brand-${p}`} name="brand" defaultValue={model?.brand} required maxLength={40} className="input" />
      </div>
      <div>
        <label htmlFor={`name-${p}`} className="label">{t("catalog.name")}</label>
        <input id={`name-${p}`} name="name" defaultValue={model?.name} required maxLength={100} className="input" />
      </div>
      <div>
        <label htmlFor={`price-${p}`} className="label">{t("catalog.guidePrice")}</label>
        <input id={`price-${p}`} name="guidePriceTnd" type="number" step="0.001" min="0" defaultValue={model?.guidePriceTnd} required className="input" />
      </div>
      <div className="md:col-span-2">
        <label htmlFor={`specs-${p}`} className="label">{t("catalog.specs")}</label>
        <textarea id={`specs-${p}`} name="specs" rows={5} defaultValue={model?.specs ?? "{}"} className="input font-mono text-sm" spellCheck={false} />
      </div>
      <div className="flex items-center gap-3 md:col-span-2">
        <button className="btn-primary" disabled={pending}>{model ? t("save") : t("catalog.create")}</button>
        {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-brand-800" : "text-red-700"}`}>{msg.text}</p>}
      </div>
    </form>
  );
}
