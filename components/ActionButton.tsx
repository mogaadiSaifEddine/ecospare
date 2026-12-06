"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

/** Small button that runs a server action returning ActionResult, with confirm + error display. */
export function ActionButton({
  action,
  children,
  className = "btn-secondary",
  confirm,
  testId,
}: {
  action: () => Promise<{ ok: boolean; error?: string }>;
  children: React.ReactNode;
  className?: string;
  confirm?: string;
  testId?: string;
}) {
  const t = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        className={className}
        disabled={pending}
        data-testid={testId}
        onClick={() =>
          start(async () => {
            if (confirm && !window.confirm(confirm)) return;
            setError(null);
            const r = await action();
            if (!r.ok) setError(r.error ?? "UNKNOWN");
            else router.refresh();
          })
        }
      >
        {children}
      </button>
      {error && <span role="alert" className="mt-1 text-xs text-red-700">{t.has(error) ? t(error) : t("UNKNOWN")}</span>}
    </span>
  );
}
