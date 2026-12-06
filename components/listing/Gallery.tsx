"use client";

import Image from "next/image";
import { useState } from "react";
import { useTranslations } from "next-intl";

export function Gallery({ photos, title, serialIndex }: { photos: string[]; title: string; serialIndex: number }) {
  const t = useTranslations("listing");
  const [i, setI] = useState(0);
  if (!photos.length) return <div className="card aspect-[4/3] bg-slate-100" />;
  return (
    <div>
      <div className="card relative aspect-[4/3] overflow-hidden bg-slate-100">
        <Image
          src={photos[i]}
          alt={t("photoAlt", { title, n: i + 1, total: photos.length })}
          fill
          priority={i === 0}
          sizes="(min-width: 768px) 55vw, 100vw"
          className="object-contain"
        />
        {i === serialIndex && <span className="badge absolute bottom-2 start-2 bg-slate-900/80 text-white">{t("serialPhoto")}</span>}
      </div>
      {photos.length > 1 && (
        <ul className="mt-2 flex gap-2 overflow-x-auto pb-1" aria-label={t("photos")}>
          {photos.map((p, n) => (
            <li key={p} className="shrink-0">
              <button
                type="button"
                onClick={() => setI(n)}
                aria-label={t("showPhoto", { n: n + 1 })}
                aria-pressed={n === i}
                className={`relative block size-16 overflow-hidden rounded-lg border-2 ${n === i ? "border-brand-600" : "border-transparent"}`}
              >
                <Image src={p} alt="" fill sizes="64px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
