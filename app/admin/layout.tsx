import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireRole, isAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(["MODERATOR", "ADMIN"]);
  const t = await getTranslations("admin");
  const links = [
    { href: "/admin", key: "overview" },
    { href: "/admin/moderation", key: "moderation" },
    { href: "/admin/disputes", key: "disputes" },
    { href: "/admin/users", key: "users" },
    ...(isAdmin(user) ? [{ href: "/admin/catalog", key: "catalog" }, { href: "/admin/fees", key: "fees" }] : []),
    { href: "/admin/audit", key: "audit" },
  ];
  return (
    <div className="container-page py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <span className="badge bg-slate-900 text-white">{user.role}</span>
      </div>
      <nav aria-label={t("title")} className="mt-4 flex gap-1 overflow-x-auto border-b border-slate-200">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="btn-ghost shrink-0 rounded-b-none">{t(`nav.${l.key}`)}</Link>
        ))}
      </nav>
      <div className="mt-6">{children}</div>
    </div>
  );
}
