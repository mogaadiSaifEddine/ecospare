"use client";

import Image from "next/image";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { Category, Condition } from "@prisma/client";
import { CATEGORIES, CITIES, CONDITIONS, EVIDENCE_HINTS, SPEC_KEYS, type EvidenceItem } from "@/lib/catalog";
import { formatTnd, priceVerdict, quote, toMillimes, toTnd } from "@/lib/money";
import type { FeeSettings } from "@/lib/fees";
import { MAX_PHOTOS, MIN_PHOTOS } from "@/lib/validation/listing";
import { saveListingAction, uploadListingPhotoAction } from "./actions";

export type ModelOption = { id: string; category: Category; brand: string; name: string; specs: Record<string, unknown>; guidePriceTnd: number };

export type ListingFormInitial = {
  id?: string;
  status?: string;
  modelId?: string;
  category?: Category;
  condition?: Condition;
  priceTnd?: number;
  city?: string;
  usage?: string;
  description?: string;
  evidence?: EvidenceItem[];
  photos?: string[];
  serialPhotoIndex?: number;
};

export function ListingForm({ models, fees, initial, defaultCity }: { models: ModelOption[]; fees: FeeSettings; initial?: ListingFormInitial; defaultCity?: string }) {
  const t = useTranslations("sell");
  const tc = useTranslations("categories");
  const tcond = useTranslations("conditions");
  const te = useTranslations("evidence");
  const ts = useTranslations("specs");
  const terr = useTranslations("errors");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [category, setCategory] = useState<Category | undefined>(initial?.category);
  const [modelId, setModelId] = useState(initial?.modelId ?? "");
  const [condition, setCondition] = useState<Condition | undefined>(initial?.condition);
  const [price, setPrice] = useState(initial?.priceTnd ? String(initial.priceTnd) : "");
  const [city, setCity] = useState(initial?.city ?? defaultCity ?? "");
  const [usage, setUsage] = useState(initial?.usage ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [evidence, setEvidence] = useState<EvidenceItem[]>(initial?.evidence ?? []);
  const [photos, setPhotos] = useState<string[]>(initial?.photos ?? []);
  const [serial, setSerial] = useState(initial?.serialPhotoIndex ?? 0);
  const [uploading, setUploading] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const categoryModels = useMemo(() => models.filter((m) => m.category === category), [models, category]);
  const model = models.find((m) => m.id === modelId);

  function pickCategory(c: Category) {
    setCategory(c);
    if (model?.category !== c) setModelId("");
    // Pre-fill evidence rows with the hints for this category (keeps anything already typed).
    setEvidence((prev) => {
      const kept = prev.filter((e) => e.value.trim());
      const hints = EVIDENCE_HINTS[c].map((h) => ({ label: te(`${h.key}.label`), value: "" })).filter((h) => !kept.some((k) => k.label === h.label));
      return [...kept, ...hints];
    });
  }

  const priceNum = Number(price.replace(",", "."));
  const validPrice = Number.isFinite(priceNum) && priceNum > 0;
  const verdict = model && validPrice ? priceVerdict(priceNum, model.guidePriceTnd) : null;
  const q = validPrice ? quote(toMillimes(priceNum), "COURIER", fees) : null;

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX_PHOTOS - photos.length;
    const list = Array.from(files).slice(0, room);
    if (files.length > room) setErrors((e) => ({ ...e, photos: "photosMax" }));
    setUploading((n) => n + list.length);
    await Promise.all(
      list.map(async (file) => {
        const fd = new FormData();
        fd.set("file", file);
        const res = await uploadListingPhotoAction(fd);
        setUploading((n) => n - 1);
        if (res.ok && res.data) setPhotos((p) => (p.length < MAX_PHOTOS ? [...p, res.data!.url] : p));
        else if (!res.ok) setErrors((e) => ({ ...e, photos: res.error }));
      }),
    );
    if (fileRef.current) fileRef.current.value = "";
  }

  function removePhoto(i: number) {
    setPhotos((p) => p.filter((_, n) => n !== i));
    setSerial((s) => (s === i ? 0 : s > i ? s - 1 : s));
  }
  function movePhoto(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= photos.length) return;
    setPhotos((p) => {
      const c = [...p];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
    setSerial((s) => (s === i ? j : s === j ? i : s));
  }

  function submit(intent: "draft" | "publish") {
    setFormError(null);
    setErrors({});
    startTransition(async () => {
      const res = await saveListingAction(initial?.id ?? null, {
        modelId,
        condition: condition ?? ("" as Condition),
        priceTnd: price.replace(",", ".") as unknown as number,
        city: city as (typeof CITIES)[number],
        usage,
        description,
        evidence,
        photos,
        serialPhotoIndex: serial,
        intent,
      });
      if (res.ok && res.data) {
        router.push(res.data.status === "ACTIVE" ? `/listing/${res.data.id}?published=1` : `/my-listings?saved=1`);
        router.refresh();
      } else if (!res.ok) {
        setErrors(res.fields ?? {});
        setFormError(res.error);
        requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true'], [data-error='true']")?.focus());
      }
    });
  }

  const err = (field: string) =>
    errors[field] ? (
      <p id={`${field}-error`} role="alert" className="mt-1 text-sm text-red-700">
        {terr.has(`fields.${errors[field]}`) ? terr(`fields.${errors[field]}`) : terr.has(errors[field]) ? terr(errors[field]) : terr("fields.invalid")}
      </p>
    ) : null;
  const isActive = initial?.status === "ACTIVE";

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        submit("publish");
      }}
      noValidate
    >
      {/* 1. Category */}
      <fieldset className="card p-4" data-error={Boolean(errors.model) && !category}>
        <legend className="px-1 text-lg font-bold">1. {t("category")}</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CATEGORIES.map((c) => (
            <label key={c} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl border p-2 text-center text-sm font-semibold has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-600`}>
              <input type="radio" name="category" value={c} checked={category === c} onChange={() => pickCategory(c)} className="sr-only" />
              {tc(c)}
            </label>
          ))}
        </div>
      </fieldset>

      {/* 2. Model */}
      <fieldset className="card p-4" disabled={!category}>
        <legend className="px-1 text-lg font-bold">2. {t("model")}</legend>
        <label htmlFor="modelId" className="label mt-2">{t("modelLabel")}</label>
        <select id="modelId" value={modelId} onChange={(e) => setModelId(e.target.value)} className="input" aria-invalid={Boolean(errors.modelId)} aria-describedby={errors.modelId ? "modelId-error" : undefined}>
          <option value="">{category ? t("modelPlaceholder") : t("pickCategoryFirst")}</option>
          {categoryModels.map((m) => (
            <option key={m.id} value={m.id}>{m.brand} {m.name}</option>
          ))}
        </select>
        {err("modelId")}
        <p className="mt-1 text-xs text-slate-500">{t("modelMissing")}</p>
        {model && (
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl bg-slate-50 p-3 text-sm" aria-label={t("specsFilled")}>
            {SPEC_KEYS[model.category].filter((k) => model.specs[k] != null).map((k) => (
              <div key={k} className="flex justify-between gap-2">
                <dt className="text-slate-500">{ts(k)}</dt>
                <dd className="font-medium">{String(model.specs[k])}</dd>
              </div>
            ))}
          </dl>
        )}
      </fieldset>

      {/* 3. Condition */}
      <fieldset className="card p-4">
        <legend className="px-1 text-lg font-bold">3. {t("condition")}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-5" aria-describedby={errors.condition ? "condition-error" : undefined}>
          {CONDITIONS.map((c) => (
            <label key={c} className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border p-2 text-center text-sm font-semibold has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-600">
              <input type="radio" name="condition" value={c} checked={condition === c} onChange={() => setCondition(c)} className="sr-only" />
              {tcond(c)}
            </label>
          ))}
        </div>
        {err("condition")}
      </fieldset>

      {/* 4. Price */}
      <fieldset className="card p-4">
        <legend className="px-1 text-lg font-bold">4. {t("price")}</legend>
        <div className="mt-2 grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="price" className="label">{t("priceLabel")}</label>
            <div className="relative">
              <input id="price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className="input pe-14" aria-invalid={Boolean(errors.priceTnd)} aria-describedby="price-help" />
              <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-sm text-slate-500">TND</span>
            </div>
            {err("priceTnd")}
            <div id="price-help" aria-live="polite" className="mt-2 text-sm">
              {model && <p className="text-slate-600">{t("guidePrice", { price: formatTnd(model.guidePriceTnd, locale) })}</p>}
              {verdict?.verdict === "HIGH" && (
                <p className="mt-1 rounded-lg bg-amber-50 p-2 font-medium text-amber-900" data-testid="price-warning">
                  {t("priceWarning", { pct: verdict.diffPct ?? 0 })}
                </p>
              )}
              {verdict?.verdict === "GREAT" && <p className="mt-1 rounded-lg bg-brand-50 p-2 text-brand-900">{t("priceGreat")}</p>}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 text-sm" aria-live="polite">
            <p className="font-semibold">{t("payoutTitle")}</p>
            <dl className="mt-2 space-y-1">
              <div className="flex justify-between"><dt>{t("itemPrice")}</dt><dd>{q ? formatTnd(toTnd(q.item), locale) : "—"}</dd></div>
              <div className="flex justify-between"><dt>{t("commission", { pct: fees.commissionPct, min: fees.commissionMinTnd })}</dt><dd>{q ? `− ${formatTnd(toTnd(q.commission), locale)}` : "—"}</dd></div>
              <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-bold"><dt>{t("netPayout")}</dt><dd data-testid="net-payout">{q ? formatTnd(toTnd(q.sellerNet), locale) : "—"}</dd></div>
            </dl>
            <p className="mt-2 text-xs text-slate-500">{t("listingFree")}</p>
          </div>
        </div>
      </fieldset>

      {/* 5. Details */}
      <fieldset className="card space-y-3 p-4">
        <legend className="px-1 text-lg font-bold">5. {t("details")}</legend>
        <div>
          <label htmlFor="city" className="label">{t("city")}</label>
          <select id="city" value={city} onChange={(e) => setCity(e.target.value)} className="input" aria-invalid={Boolean(errors.city)}>
            <option value="">{t("cityPlaceholder")}</option>
            {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {err("city")}
        </div>
        <div>
          <label htmlFor="usage" className="label">{t("usage")}</label>
          <input id="usage" value={usage} onChange={(e) => setUsage(e.target.value)} maxLength={200} className="input" placeholder={t("usagePlaceholder")} />
        </div>
        <div>
          <label htmlFor="description" className="label">{t("description")}</label>
          <textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={3000} rows={4} className="input" />
        </div>
      </fieldset>

      {/* 6. Evidence */}
      <fieldset className="card p-4">
        <legend className="px-1 text-lg font-bold">6. {t("evidence")}</legend>
        <p className="mt-1 text-sm text-slate-600">{t("evidenceHelp")}</p>
        {category && (
          <ul className="mt-2 list-inside list-disc text-sm text-slate-600">
            {EVIDENCE_HINTS[category].map((h) => (
              <li key={h.key}>{te(`${h.key}.hint`)}</li>
            ))}
          </ul>
        )}
        <div className="mt-3 space-y-2">
          {evidence.map((row, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <div>
                <label htmlFor={`ev-label-${i}`} className="label">{t("evidenceLabel")}</label>
                <input id={`ev-label-${i}`} value={row.label} maxLength={60} onChange={(e) => setEvidence((ev) => ev.map((r, n) => (n === i ? { ...r, label: e.target.value } : r)))} className="input" />
              </div>
              <div>
                <label htmlFor={`ev-value-${i}`} className="label">{t("evidenceValue")}</label>
                <input id={`ev-value-${i}`} value={row.value} maxLength={120} onChange={(e) => setEvidence((ev) => ev.map((r, n) => (n === i ? { ...r, value: e.target.value } : r)))} className="input" />
              </div>
              <button type="button" className="btn-ghost" onClick={() => setEvidence((ev) => ev.filter((_, n) => n !== i))} aria-label={t("removeEvidence", { n: i + 1 })}>✕</button>
            </div>
          ))}
        </div>
        {evidence.length < 10 && (
          <button type="button" className="btn-secondary mt-3" onClick={() => setEvidence((ev) => [...ev, { label: "", value: "" }])}>+ {t("addEvidence")}</button>
        )}
        <p className="mt-2 text-sm text-slate-600">{evidence.some((e) => e.label.trim() && e.value.trim()) ? t("willBeTested") : t("notTested")}</p>
      </fieldset>

      {/* 7. Photos */}
      <fieldset className="card p-4" data-error={Boolean(errors.photos || errors.serialPhotoIndex)} tabIndex={errors.photos ? -1 : undefined}>
        <legend className="px-1 text-lg font-bold">7. {t("photos")}</legend>
        <p className="mt-1 text-sm text-slate-600">{t("photosHelp", { min: MIN_PHOTOS, max: MAX_PHOTOS })}</p>
        {photos.length > 0 && (
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {photos.map((p, i) => (
              <li key={p} className="rounded-xl border border-slate-200 p-2">
                <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100">
                  <Image src={p} alt={t("photoN", { n: i + 1 })} fill sizes="200px" className="object-cover" />
                </div>
                <label className="mt-2 flex min-h-11 items-center gap-2 text-xs font-medium">
                  <input type="radio" name="serial" checked={serial === i} onChange={() => setSerial(i)} />
                  {t("serialSticker")}
                </label>
                <div className="flex justify-between">
                  <button type="button" className="btn-ghost px-2" onClick={() => movePhoto(i, -1)} disabled={i === 0} aria-label={t("moveLeft", { n: i + 1 })}>←</button>
                  <button type="button" className="btn-ghost px-2 text-red-700" onClick={() => removePhoto(i)} aria-label={t("removePhoto", { n: i + 1 })}>✕</button>
                  <button type="button" className="btn-ghost px-2" onClick={() => movePhoto(i, 1)} disabled={i === photos.length - 1} aria-label={t("moveRight", { n: i + 1 })}>→</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {photos.length < MAX_PHOTOS && (
          <div className="mt-3">
            <label htmlFor="photo-input" className="btn-secondary cursor-pointer">{t("addPhotos")}</label>
            <input
              id="photo-input"
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/avif"
              multiple
              className="sr-only"
              onChange={(e) => onFiles(e.target.files)}
              data-testid="photo-input"
            />
          </div>
        )}
        <p aria-live="polite" className="mt-2 text-sm text-slate-600">
          {uploading > 0 ? t("uploading", { n: uploading }) : t("photoCount", { n: photos.length, max: MAX_PHOTOS })}
        </p>
        {err("photos")}
        {err("serialPhotoIndex")}
      </fieldset>

      {formError && formError !== "VALIDATION" && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{terr.has(formError) ? terr(formError) : terr("UNKNOWN")}</p>
      )}
      {formError === "VALIDATION" && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{terr("VALIDATION")}</p>}

      <div className="sticky bottom-16 z-10 flex gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg md:bottom-4">
        {!isActive && (
          <button type="button" className="btn-secondary flex-1" disabled={pending || uploading > 0} onClick={() => submit("draft")}>
            {t("saveDraft")}
          </button>
        )}
        <button type="submit" className="btn-primary flex-1" disabled={pending || uploading > 0}>
          {pending ? t("saving") : isActive ? t("saveChanges") : t("publish")}
        </button>
      </div>
    </form>
  );
}
