"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { makeOfferAction, reportListingAction, respondOfferAction, startThreadAction } from "@/app/trust/actions";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string } | undefined>, onOk?: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r && !r.ok) setError(r.error ?? "UNKNOWN");
      else {
        onOk?.();
        router.refresh();
      }
    });
  return { pending, error, run };
}

function ErrorText({ code }: { code: string | null }) {
  const t = useTranslations("errors");
  if (!code) return null;
  return <p role="alert" className="mt-1 text-sm text-red-700">{t.has(code) ? t(code) : t("UNKNOWN")}</p>;
}

export function OfferForm({ listingId, min, max }: { listingId: string; min: number; max: number }) {
  const t = useTranslations("listing");
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const { pending, error, run } = useAction();
  if (!open) return <button type="button" className="btn-secondary w-full" onClick={() => setOpen(true)} data-testid="offer-open">{t("makeOffer")}</button>;
  return (
    <form className="rounded-xl border border-slate-200 p-3" onSubmit={(e) => { e.preventDefault(); run(() => makeOfferAction(listingId, amount), () => setOpen(false)); }}>
      <label htmlFor="offer-amount" className="label">{t("offerAmount")}</label>
      <div className="flex gap-2">
        <input id="offer-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="input" placeholder={`${min} – ${max - 1}`} aria-describedby="offer-help" />
        <button className="btn-primary" disabled={pending}>{t("sendOffer")}</button>
      </div>
      <p id="offer-help" className="mt-1 text-xs text-slate-500">{t("offerHelp", { min })}</p>
      <ErrorText code={error} />
    </form>
  );
}

export function OwnerOfferButtons({ offerId }: { offerId: string }) {
  const t = useTranslations("listing");
  const { pending, error, run } = useAction();
  return (
    <span className="flex gap-1">
      <button className="btn-primary px-3" disabled={pending} onClick={() => run(() => respondOfferAction(offerId, "ACCEPT"))}>{t("accept")}</button>
      <button className="btn-secondary px-3" disabled={pending} onClick={() => run(() => respondOfferAction(offerId, "DECLINE"))}>{t("decline")}</button>
      <ErrorText code={error} />
    </span>
  );
}

export function ContactForm({ listingId }: { listingId: string }) {
  const t = useTranslations("listing");
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const { pending, error, run } = useAction();
  if (!open) return <button type="button" className="btn-secondary w-full" onClick={() => setOpen(true)}>{t("contactSeller")}</button>;
  return (
    <form className="rounded-xl border border-slate-200 p-3" onSubmit={(e) => { e.preventDefault(); run(() => startThreadAction(listingId, body)); }}>
      <label htmlFor="first-message" className="label">{t("yourMessage")}</label>
      <textarea id="first-message" value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={1000} className="input" placeholder={t("messagePlaceholder")} />
      <p className="mt-1 text-xs text-slate-500">{t("chatSafety")}</p>
      <button className="btn-primary mt-2 w-full" disabled={pending || !body.trim()}>{t("send")}</button>
      <ErrorText code={error} />
    </form>
  );
}

export function ReportButton({ listingId }: { listingId: string }) {
  const t = useTranslations("listing");
  const [done, setDone] = useState(false);
  const { pending, error, run } = useAction();
  if (done) return <p role="status" className="text-center text-xs text-slate-500">{t("reported")}</p>;
  return (
    <div className="text-center">
      <button
        type="button"
        className="btn-ghost text-xs text-slate-500"
        disabled={pending}
        onClick={() => {
          const reason = window.prompt(t("reportPrompt"));
          if (reason && reason.trim().length >= 3) run(() => reportListingAction(listingId, reason), () => setDone(true));
        }}
      >
        {t("report")}
      </button>
      <ErrorText code={error} />
    </div>
  );
}
