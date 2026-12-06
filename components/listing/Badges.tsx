import { useTranslations } from "next-intl";
import type { Condition } from "@prisma/client";
import type { PriceVerdict } from "@/lib/money";

const conditionColor: Record<Condition, string> = {
  NEW_SEALED: "bg-sky-100 text-sky-900",
  LIKE_NEW: "bg-brand-100 text-brand-900",
  GOOD: "bg-lime-100 text-lime-900",
  FAIR: "bg-amber-100 text-amber-900",
  FOR_PARTS: "bg-red-100 text-red-900",
};

export function ConditionBadge({ condition }: { condition: Condition }) {
  const t = useTranslations("conditions");
  return <span className={`badge ${conditionColor[condition]}`}>{t(condition)}</span>;
}

export function TestedBadge() {
  const t = useTranslations("listing");
  return (
    <span className="badge bg-brand-600 text-white" title={t("testedHelp")}>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-3.5" fill="currentColor">
        <path d="M8 13.6 4.4 10l-1.4 1.4L8 16.4l9-9L15.6 6z" />
      </svg>
      {t("tested")}
    </span>
  );
}

export function VerifiedBadge() {
  const t = useTranslations("seller");
  return (
    <span className="badge bg-sky-100 text-sky-900">
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-3.5" fill="currentColor">
        <path d="M10 1l2.4 2 3.1-.3.8 3 2.7 1.6-1.2 2.9 1.2 2.9-2.7 1.6-.8 3-3.1-.3L10 19l-2.4-2-3.1.3-.8-3L1 12.7 2.2 9.8 1 6.9l2.7-1.6.8-3 3.1.3zM8.6 13.5l5.6-5.6-1.2-1.2-4.4 4.4-2-2-1.2 1.2z" />
      </svg>
      {t("idVerified")}
    </span>
  );
}

const verdictStyle: Record<PriceVerdict, string> = {
  GREAT: "bg-brand-100 text-brand-900",
  FAIR: "bg-slate-100 text-slate-800",
  HIGH: "bg-amber-100 text-amber-900",
  UNKNOWN: "hidden",
};

export function VerdictBadge({ verdict }: { verdict: PriceVerdict }) {
  const t = useTranslations("verdict");
  if (verdict === "UNKNOWN") return null;
  return <span className={`badge ${verdictStyle[verdict]}`}>{t(verdict)}</span>;
}

export function Stars({ value, count }: { value: number; count?: number }) {
  const t = useTranslations("seller");
  const v = Math.round(value * 10) / 10;
  return (
    <span className="inline-flex items-center gap-1 text-sm" aria-label={t("ratingAria", { value: v, count: count ?? 0 })}>
      <span aria-hidden="true" className="text-amber-500">★</span>
      <span className="font-semibold">{count ? v.toFixed(1) : "—"}</span>
      {count != null && <span className="text-slate-500">({count})</span>}
    </span>
  );
}
