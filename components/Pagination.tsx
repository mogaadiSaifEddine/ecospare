import Link from "next/link";
import { useTranslations } from "next-intl";

export function Pagination({ page, pageCount, hrefFor }: { page: number; pageCount: number; hrefFor: (p: number) => string }) {
  const t = useTranslations("common");
  if (pageCount <= 1) return null;
  const pages = Array.from({ length: pageCount }, (_, i) => i + 1).filter((p) => p === 1 || p === pageCount || Math.abs(p - page) <= 1);
  return (
    <nav aria-label={t("pagination")} className="mt-8 flex items-center justify-center gap-1">
      {page > 1 && (
        <Link href={hrefFor(page - 1)} className="btn-secondary" rel="prev">
          {t("previous")}
        </Link>
      )}
      {pages.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && pages[i - 1] !== p - 1 && <span aria-hidden="true">…</span>}
          <Link href={hrefFor(p)} aria-current={p === page ? "page" : undefined} className={p === page ? "btn-primary min-w-11" : "btn-secondary min-w-11"}>
            {p}
          </Link>
        </span>
      ))}
      {page < pageCount && (
        <Link href={hrefFor(page + 1)} className="btn-secondary" rel="next">
          {t("next")}
        </Link>
      )}
    </nav>
  );
}
