"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { disputeAction, reviewAction } from "@/app/trust/actions";

const CATEGORIES = ["NOT_WORKING", "NOT_AS_DESCRIBED", "DAMAGED", "NOT_RECEIVED", "OTHER"] as const;

export function DisputeForm({ orderId }: { orderId: string }) {
  const t = useTranslations("orderExtras");
  const terr = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          setError(null);
          const r = await disputeAction(orderId, fd);
          if (!r.ok) setError(r.error);
          else router.refresh();
        });
      }}
    >
      <div>
        <label htmlFor="category" className="label">{t("category")}</label>
        <select id="category" name="category" className="input" defaultValue="NOT_WORKING">
          {CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="reason" className="label">{t("reason")}</label>
        <textarea id="reason" name="reason" rows={4} minLength={10} maxLength={2000} required className="input" placeholder={t("reasonPlaceholder")} />
      </div>
      <div>
        <label htmlFor="photos" className="label">{t("photos")}</label>
        <input id="photos" name="photos" type="file" accept="image/*" multiple className="block w-full text-sm file:me-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-slate-100 file:px-4 file:font-semibold" />
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{terr.has(error) ? terr(error) : terr("UNKNOWN")}</p>}
      <button className="btn-danger w-full" disabled={pending} data-testid="dispute-submit">{pending ? t("sending") : t("submit")}</button>
    </form>
  );
}

export function ReviewForm({ orderId }: { orderId: string }) {
  const t = useTranslations("orderExtras");
  const terr = useTranslations("errors");
  const router = useRouter();
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="mt-2 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await reviewAction(orderId, stars, text);
          if (!r.ok) setError(r.error);
          else router.refresh();
        });
      }}
    >
      <fieldset>
        <legend className="label">{t("rating")}</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="grid size-11 cursor-pointer place-items-center rounded-lg text-2xl has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-600">
              <input type="radio" name="stars" value={n} checked={stars === n} onChange={() => setStars(n)} className="sr-only" />
              <span aria-hidden="true" className={n <= stars ? "text-amber-500" : "text-slate-300"}>★</span>
              <span className="sr-only">{t("starsAria", { n })}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="review-text" className="label">{t("comment")}</label>
      <textarea id="review-text" value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={1000} className="input" />
      {error && <p role="alert" className="text-sm text-red-700">{terr.has(error) ? terr(error) : terr("UNKNOWN")}</p>}
      <button className="btn-primary" disabled={pending || stars === 0} data-testid="review-submit">{t("publishReview")}</button>
    </form>
  );
}
