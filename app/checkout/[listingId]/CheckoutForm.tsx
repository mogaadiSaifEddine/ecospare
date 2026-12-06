"use client";

import { useActionState, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { codAllowed, formatTnd, quote, toTnd } from "@/lib/money";
import type { FeeSettings } from "@/lib/fees";
import { checkoutAction } from "@/app/orders/actions";

const METHODS = ["CARD", "EDINAR", "WALLET", "COD"] as const;

export function CheckoutForm({ listingId, offerId, itemMillimes, fees, sellerCity, defaultPhone }: { listingId: string; offerId?: string; itemMillimes: number; fees: FeeSettings; sellerCity: string; defaultPhone: string }) {
  const t = useTranslations("checkout");
  const terr = useTranslations("errors");
  const locale = useLocale();
  const [delivery, setDelivery] = useState<"COURIER" | "MEETUP">("COURIER");
  const [method, setMethod] = useState<(typeof METHODS)[number]>("CARD");
  const [state, action, pending] = useActionState(checkoutAction, undefined);
  const q = quote(itemMillimes, delivery, fees);
  const cod = codAllowed(itemMillimes, delivery, fees);
  const effectiveMethod = method === "COD" && !cod ? "CARD" : method;
  const f = state?.fields ?? {};
  const fieldErr = (k: string) => f[k] ? <p id={`${k}-error`} role="alert" className="mt-1 text-sm text-red-700">{terr(`fields.${f[k]}`)}</p> : null;

  return (
    <form action={action} className="mt-4 space-y-4" noValidate>
      <input type="hidden" name="listingId" value={listingId} />
      {offerId && <input type="hidden" name="offerId" value={offerId} />}

      <fieldset className="card p-4">
        <legend className="px-1 text-lg font-bold">{t("delivery")}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {(["COURIER", "MEETUP"] as const).map((d) => (
            <label key={d} className="flex min-h-16 cursor-pointer items-start gap-3 rounded-xl border p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
              <input type="radio" name="delivery" value={d} checked={delivery === d} onChange={() => setDelivery(d)} className="mt-0.5" />
              <span>
                <span className="block font-semibold">{t(`deliveries.${d}`)} · {d === "COURIER" ? formatTnd(fees.shippingTnd, locale) : t("free")}</span>
                <span className="block text-sm text-slate-600">{d === "COURIER" ? t("courierHelp") : t("meetupHelp", { city: sellerCity })}</span>
              </span>
            </label>
          ))}
        </div>
        {delivery === "COURIER" && (
          <div className="mt-3 space-y-3">
            <div>
              <label htmlFor="shippingAddress" className="label">{t("address")}</label>
              <textarea id="shippingAddress" name="shippingAddress" rows={2} required autoComplete="street-address" className="input" aria-invalid={Boolean(f.shippingAddress)} aria-describedby={f.shippingAddress ? "shippingAddress-error" : undefined} />
              {fieldErr("shippingAddress")}
            </div>
            <div>
              <label htmlFor="phone" className="label">{t("phone")}</label>
              <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={defaultPhone} placeholder="+216 20 123 456" className="input" aria-invalid={Boolean(f.phone)} aria-describedby={f.phone ? "phone-error" : undefined} />
              {fieldErr("phone")}
            </div>
          </div>
        )}
      </fieldset>

      <fieldset className="card p-4">
        <legend className="px-1 text-lg font-bold">{t("payment")}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {METHODS.map((m) => {
            const disabled = m === "COD" && !cod;
            return (
              <label key={m} className={`flex min-h-14 items-start gap-3 rounded-xl border p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>
                <input type="radio" name="paymentMethod" value={m} checked={effectiveMethod === m} disabled={disabled} onChange={() => setMethod(m)} className="mt-0.5" />
                <span>
                  <span className="block font-semibold">{t(`methods.${m}`)}</span>
                  {m === "COD" && <span className="block text-xs text-slate-600">{t("codHelp", { max: fees.codMaxTnd })}</span>}
                </span>
              </label>
            );
          })}
        </div>
        {fieldErr("paymentMethod")}
        <p className="mt-2 text-xs text-slate-500">{t("noCardStored")}</p>
      </fieldset>

      <section className="card p-4" aria-labelledby="summary-h">
        <h2 id="summary-h" className="text-lg font-bold">{t("summary")}</h2>
        <dl className="mt-2 space-y-1 text-sm" aria-live="polite">
          <div className="flex justify-between"><dt>{t("item")}</dt><dd>{formatTnd(toTnd(q.item), locale)}</dd></div>
          <div className="flex justify-between"><dt>{t("protection", { pct: fees.protectionPct, fixed: fees.protectionFixedTnd })}</dt><dd>{formatTnd(toTnd(q.protectionFee), locale)}</dd></div>
          <div className="flex justify-between"><dt>{t("shipping")}</dt><dd>{q.shipping ? formatTnd(toTnd(q.shipping), locale) : t("free")}</dd></div>
          <div className="flex justify-between border-t border-slate-200 pt-2 text-lg font-bold"><dt>{t("total")}</dt><dd data-testid="checkout-total">{formatTnd(toTnd(q.total), locale)}</dd></div>
        </dl>
        <p className="mt-3 rounded-xl bg-brand-50 p-3 text-sm text-brand-900">{t("escrowNote", { hours: fees.releaseHours })}</p>
      </section>

      {state?.error && state.error !== "VALIDATION" && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{terr.has(state.error) ? terr(state.error) : terr("UNKNOWN")}</p>}
      <button className="btn-primary w-full text-base" disabled={pending} data-testid="pay-button">
        {pending ? t("processing") : effectiveMethod === "COD" ? t("placeOrder") : t("pay", { total: formatTnd(toTnd(q.total), locale) })}
      </button>
    </form>
  );
}
