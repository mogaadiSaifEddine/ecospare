"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { sendMessageAction } from "@/app/trust/actions";

export function Composer({ threadId }: { threadId: string }) {
  const t = useTranslations("messages");
  const terr = useTranslations("errors");
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);
  const [pending, start] = useTransition();

  // Lightweight polling for new messages (swap for websockets/SSE later).
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 8000);
    return () => clearInterval(id);
  }, [router]);
  useEffect(() => {
    window.scrollTo({ top: document.body.scrollHeight });
  }, []);

  return (
    <form
      className="sticky bottom-16 mt-4 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg md:bottom-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const r = await sendMessageAction(threadId, body);
          if (!r.ok) return setError(r.error);
          setNotice(Boolean(r.data?.flagged));
          setBody("");
          router.refresh();
          requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }));
        });
      }}
    >
      <label htmlFor="message" className="sr-only">{t("write")}</label>
      <div className="flex items-end gap-2">
        <textarea
          id="message"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          rows={1}
          maxLength={1000}
          placeholder={t("write")}
          className="input max-h-40 resize-none"
        />
        <button className="btn-primary" disabled={pending || !body.trim()}>{t("send")}</button>
      </div>
      {notice && <p role="status" className="mt-1 text-xs text-amber-800">{t("maskedWarning")}</p>}
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{terr.has(error) ? terr(error) : terr("UNKNOWN")}</p>}
    </form>
  );
}
