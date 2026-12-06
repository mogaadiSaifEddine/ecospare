"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { Delivery, OrderStatus } from "@prisma/client";
import { cancelAction, confirmAction, handoverAction, receivedAction, resumePaymentAction, shipAction } from "../actions";

type Props = { orderId: string; status: OrderStatus; delivery: Delivery; actor: "BUYER" | "SELLER" | "STAFF"; canDispute: boolean };

export function OrderActions({ orderId, status, delivery, actor, canDispute }: Props) {
  const t = useTranslations("orderActions");
  const terr = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [tracking, setTracking] = useState("");
  const [code, setCode] = useState("");

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, confirmText?: string) =>
    start(async () => {
      if (confirmText && !window.confirm(confirmText)) return;
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "UNKNOWN");
      else router.refresh();
    });

  const errorBox = error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{terr.has(error) ? terr(error) : terr("UNKNOWN")}</p>;

  if (actor === "BUYER") {
    return (
      <div className="space-y-3">
        {status === "PENDING_PAYMENT" && (
          <div className="flex flex-wrap gap-2">
            <form action={resumePaymentAction.bind(null, orderId)}><button className="btn-primary">{t("payNow")}</button></form>
            <button className="btn-secondary" disabled={pending} onClick={() => run(() => cancelAction(orderId), t("confirmCancel"))}>{t("cancel")}</button>
          </div>
        )}
        {status === "SHIPPED" && delivery === "COURIER" && (
          <button className="btn-primary w-full" disabled={pending} onClick={() => run(() => receivedAction(orderId))} data-testid="received-button">{t("received")}</button>
        )}
        {status === "DELIVERED" && (
          <div className="space-y-2">
            <button className="btn-primary w-full" disabled={pending} onClick={() => run(() => confirmAction(orderId), t("confirmConfirm"))} data-testid="confirm-button">{t("confirm")}</button>
            {canDispute && <a href="#dispute" className="btn-secondary w-full">{t("dispute")}</a>}
          </div>
        )}
        {errorBox}
      </div>
    );
  }

  if (actor === "SELLER" && status === "PAID") {
    return delivery === "COURIER" ? (
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => shipAction(orderId, tracking)); }}>
        <label htmlFor="tracking" className="label">{t("trackingLabel")}</label>
        <input id="tracking" value={tracking} onChange={(e) => setTracking(e.target.value)} className="input" placeholder="RR123456789TN" autoComplete="off" />
        <button className="btn-primary w-full" disabled={pending} data-testid="ship-button">{t("ship")}</button>
        {errorBox}
      </form>
    ) : (
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => handoverAction(orderId, code)); }}>
        <label htmlFor="code" className="label">{t("codeLabel")}</label>
        <input id="code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))} className="input text-center text-2xl tracking-[0.5em]" inputMode="numeric" autoComplete="one-time-code" maxLength={4} />
        <p className="text-xs text-slate-600">{t("codeHelp")}</p>
        <button className="btn-primary w-full" disabled={pending || code.length !== 4} data-testid="handover-button">{t("handover")}</button>
        {errorBox}
      </form>
    );
  }
  return errorBox || null;
}
