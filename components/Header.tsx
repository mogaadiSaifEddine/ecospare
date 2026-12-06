import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getCurrentUser, isStaff } from "@/lib/auth/session";
import { Logo } from "./Logo";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { signOutAction } from "@/app/(auth)/actions";

export async function Header() {
  const [t, user] = await Promise.all([getTranslations("nav"), getCurrentUser()]);
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="container-page flex items-center gap-3 py-2">
        <Link href="/" aria-label="Ecospare" className="flex shrink-0 items-center">
          <Logo className="text-xl" />
        </Link>
        <form action="/browse" role="search" className="hidden flex-1 md:block">
          <label htmlFor="header-q" className="sr-only">
            {t("search")}
          </label>
          <input id="header-q" name="q" type="search" placeholder={t("searchPlaceholder")} className="input" />
        </form>
        <nav aria-label={t("main")} className="ms-auto flex items-center gap-1">
          <Link href="/browse" className="btn-ghost hidden md:inline-flex">
            {t("browse")}
          </Link>
          {user && (
            <>
              <Link href="/messages" className="btn-ghost hidden md:inline-flex">
                {t("messages")}
              </Link>
              <Link href="/orders" className="btn-ghost hidden md:inline-flex">
                {t("orders")}
              </Link>
              {isStaff(user) && (
                <Link href="/admin" className="btn-ghost hidden md:inline-flex">
                  {t("admin")}
                </Link>
              )}
            </>
          )}
          <Link href="/sell" className="btn-primary">
            {t("sell")}
          </Link>
          <LocaleSwitcher />
          {user ? (
            <details className="relative">
              <summary className="btn-ghost cursor-pointer list-none" aria-label={t("account")}>
                <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-brand-100 font-bold text-brand-800">
                  {(user.name ?? user.email ?? "?").charAt(0).toUpperCase()}
                </span>
              </summary>
              <div className="card absolute end-0 mt-2 w-56 p-2">
                <p className="truncate px-3 py-2 text-sm text-slate-500">{user.email}</p>
                <Link href={`/u/${user.id}`} className="btn-ghost w-full justify-start">
                  {t("profile")}
                </Link>
                <Link href="/account" className="btn-ghost w-full justify-start">
                  {t("account")}
                </Link>
                <Link href="/my-listings" className="btn-ghost w-full justify-start">
                  {t("myListings")}
                </Link>
                <form action={signOutAction}>
                  <button className="btn-ghost w-full justify-start text-red-700">{t("signOut")}</button>
                </form>
              </div>
            </details>
          ) : (
            <Link href="/login" className="btn-secondary">
              {t("signIn")}
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
