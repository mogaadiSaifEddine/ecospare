import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Logo } from "./Logo";

export async function Footer() {
  const t = await getTranslations("footer");
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white py-8 pb-24 md:pb-8">
      <div className="container-page flex flex-col gap-4 text-sm text-slate-600 md:flex-row md:items-center md:justify-between">
        <div>
          <Logo />
          <p className="mt-2 max-w-sm">{t("about")}</p>
        </div>
        <ul className="flex flex-wrap gap-x-4">
          <li><Link href="/#escrow" className="inline-flex items-center hover:underline">{t("howItWorks")}</Link></li>
          <li><Link href="/browse" className="inline-flex items-center hover:underline">{t("browse")}</Link></li>
          <li><Link href="/sell" className="inline-flex items-center hover:underline">{t("sell")}</Link></li>
        </ul>
        <p>© {new Date().getFullYear()} Ecospare · {t("madeIn")}</p>
      </div>
    </footer>
  );
}
