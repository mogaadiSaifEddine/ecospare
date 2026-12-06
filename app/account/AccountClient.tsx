"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { requestOtpAction, submitIdAction, updateProfileAction, verifyOtpAction } from "@/app/trust/actions";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const run = <T,>(fn: () => Promise<{ ok: true; data?: T } | { ok: false; error: string }>, onOk?: (d?: T) => void) =>
    start(async () => {
      setError(null);
      setOk(false);
      const r = await fn();
      if (!r.ok) return setError(r.error);
      setOk(true);
      onOk?.(r.data);
      router.refresh();
    });
  return { pending, error, ok, run };
}

function Err({ code }: { code: string | null }) {
  const t = useTranslations("errors");
  if (!code) return null;
  return <p role="alert" className="text-sm text-red-700">{t.has(code) ? t(code) : t("UNKNOWN")}</p>;
}

export function ProfileForm({ name, city, cities }: { name: string; city: string; cities: string[] }) {
  const t = useTranslations("account");
  const { pending, error, ok, run } = useRun();
  return (
    <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(() => updateProfileAction(fd)); }}>
      <div>
        <label htmlFor="name" className="label">{t("name")}</label>
        <input id="name" name="name" defaultValue={name} required minLength={2} maxLength={60} autoComplete="name" className="input" />
      </div>
      <div>
        <label htmlFor="city" className="label">{t("city")}</label>
        <select id="city" name="city" defaultValue={city} className="input">
          <option value="">—</option>
          {cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <Err code={error} />
      {ok && <p role="status" className="text-sm text-brand-800">{t("saved")}</p>}
      <button className="btn-primary" disabled={pending}>{t("save")}</button>
    </form>
  );
}

export function PhoneVerify({ defaultPhone }: { defaultPhone: string }) {
  const t = useTranslations("account");
  const [phone, setPhone] = useState(defaultPhone);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const { pending, error, run } = useRun();
  return sentTo ? (
    <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => verifyOtpAction(code)); }}>
      <p className="text-sm text-slate-600">{t("codeSent", { phone: sentTo })}</p>
      <label htmlFor="otp" className="label">{t("code")}</label>
      <input id="otp" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" className="input text-center text-xl tracking-[0.4em]" />
      <Err code={error} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={pending || code.length !== 6}>{t("verify")}</button>
        <button type="button" className="btn-ghost" onClick={() => setSentTo(null)}>{t("changeNumber")}</button>
      </div>
    </form>
  ) : (
    <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => requestOtpAction(phone), (p) => setSentTo(String(p))); }}>
      <label htmlFor="phone" className="label">{t("phoneLabel")}</label>
      <input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+216 20 123 456" autoComplete="tel" className="input" />
      <Err code={error} />
      <button className="btn-primary" disabled={pending}>{t("sendCode")}</button>
    </form>
  );
}

export function IdVerify() {
  const t = useTranslations("account");
  const { pending, error, run } = useRun();
  return (
    <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(() => submitIdAction(fd)); }}>
      <label htmlFor="document" className="label">{t("idDocument")}</label>
      <input id="document" name="document" type="file" accept="image/*" required className="block w-full text-sm file:me-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-slate-100 file:px-4 file:font-semibold" />
      <p className="text-xs text-slate-500">{t("idPrivacy")}</p>
      <Err code={error} />
      <button className="btn-primary" disabled={pending}>{t("idSubmit")}</button>
    </form>
  );
}
