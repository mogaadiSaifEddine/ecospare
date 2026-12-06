import Link from "next/link";
import { getTranslations } from "next-intl/server";

const items = [
  { href: "/", key: "home", icon: "M3 11l9-8 9 8v10a1 1 0 01-1 1h-5v-7H9v7H4a1 1 0 01-1-1z" },
  { href: "/browse", key: "browse", icon: "M11 4a7 7 0 105.3 11.6L21 20M11 4a7 7 0 010 14" },
  { href: "/sell", key: "sell", icon: "M12 5v14M5 12h14" },
  { href: "/messages", key: "messages", icon: "M4 5h16v11H8l-4 4z" },
  { href: "/orders", key: "orders", icon: "M4 7h16l-1 13H5zM9 7a3 3 0 016 0" },
] as const;

export async function MobileNav() {
  const t = await getTranslations("nav");
  return (
    <nav aria-label={t("mobile")} className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white md:hidden">
      <ul className="grid grid-cols-5">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-slate-600">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={i.icon} />
              </svg>
              {t(i.key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
