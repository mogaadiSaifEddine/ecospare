"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { resolveDisputeAction } from "../actions";

export function ResolveForm({ orderId }: { orderId: string }) {
  const t = useTranslations("admin");
  const terr = useTranslations("errors");
  const router = useRouter();
  const [decision, setDecision] = useState<"REFUND" | "RELEASE" | "">("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3 rounded-xl border border-slate-200 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          setError(null);
          const r = await resolveDisputeAction(orderId, fd);
          if (!r.ok) setError(r.error);
          else router.refresh();
        });
      }}
    >
      <fieldset>
        <legend className="label">{t("disputes.decision")}</legend>
        <div className="space-y-1">
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="decision" value="REFUND" required onChange={() => setDecision("REFUND")} /> {t("disputes.refundBuyer")}</label>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="decision" value="RELEASE" onChange={() => setDecision("RELEASE")} /> {t("disputes.releaseSeller")}</label>
        </div>
      </fieldset>
      {decision === "REFUND" && (
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="relist" defaultChecked /> {t("disputes.relist")}</label>
      )}
      <div>
        <label htmlFor={`notes-${orderId}`} className="label">{t("disputes.notes")}</label>
        <textarea id={`notes-${orderId}`} name="notes" rows={3} required minLength={3} className="input" />
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{terr.has(error) ? terr(error) : terr("UNKNOWN")}</p>}
      <button className="btn-primary w-full" disabled={pending || !decision} data-testid="resolve-submit">{t("disputes.resolve")}</button>
    </form>
  );
}
