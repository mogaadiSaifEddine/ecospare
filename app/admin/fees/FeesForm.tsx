"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { FeeSettings } from "@/lib/fees";
import { saveFeesAction } from "../actions";

export function FeesForm({ fees }: { fees: FeeSettings }) {
  const t = useTranslations("admin");
  const terr = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="mt-4 grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await saveFeesAction(fd);
          setMsg(r.ok ? { ok: true, text: t("saved") } : { ok: false, text: terr.has(r.error) ? terr(r.error) : terr("UNKNOWN") });
          if (r.ok) router.refresh();
        });
      }}
    >
      {(Object.keys(fees) as (keyof FeeSettings)[]).map((k) => (
        <div key={k}>
          <label htmlFor={`fee-${k}`} className="label">{t(`fees.fields.${k}`)}</label>
          <input id={`fee-${k}`} name={k} type="number" step="any" min="0" defaultValue={fees[k]} required className="input" />
        </div>
      ))}
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className="btn-primary" disabled={pending}>{t("save")}</button>
        {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-brand-800" : "text-red-700"}`}>{msg.text}</p>}
      </div>
    </form>
  );
}
