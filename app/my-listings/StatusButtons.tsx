"use client";

import { useTransition, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { changeListingStatusAction } from "@/app/sell/actions";

export function StatusButtons({ id, status }: { id: string; status: string }) {
  const t = useTranslations("myListings");
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: "unpublish" | "remove" | "republish") =>
    start(async () => {
      if (action === "remove" && !confirm(t("confirmRemove"))) return;
      const r = await changeListingStatusAction(id, action);
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  return (
    <div className="flex flex-wrap gap-2">
      {status === "ACTIVE" && <button className="btn-secondary" disabled={pending} onClick={() => run("unpublish")}>{t("unpublish")}</button>}
      {(status === "DRAFT" || status === "REMOVED") && <button className="btn-secondary" disabled={pending} onClick={() => run("republish")}>{t("publish")}</button>}
      {(status === "DRAFT" || status === "ACTIVE") && <button className="btn-ghost text-red-700" disabled={pending} onClick={() => run("remove")}>{t("remove")}</button>}
      {error && <p role="alert" className="w-full text-sm text-red-700">{te.has(error) ? te(error) : te("UNKNOWN")}</p>}
    </div>
  );
}
