import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { devLoginEnabled } from "@/auth";
import { getCurrentUser } from "@/lib/auth/session";
import { googleAction, devLoginAction } from "../actions";
import { MagicLinkForm } from "./MagicLinkForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("login");
  return { title: t("title"), robots: { index: false } };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; sent?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = sp.next?.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/";
  if (await getCurrentUser()) redirect(next);
  const t = await getTranslations("login");
  const google = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

  return (
    <div className="container-page max-w-md py-10">
      <div className="card p-6">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-slate-600">{t("subtitle")}</p>
        {sp.sent ? (
          <p role="status" className="mt-6 rounded-xl bg-brand-50 p-4 text-brand-900">
            {t("sent")}
          </p>
        ) : (
          <>
            {sp.error && (
              <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">
                {t("errorGeneric")}
              </p>
            )}
            <MagicLinkForm next={next} />
            {google && (
              <form action={googleAction} className="mt-3">
                <input type="hidden" name="next" value={next} />
                <button className="btn-secondary w-full">{t("google")}</button>
              </form>
            )}
          </>
        )}
        {devLoginEnabled && (
          <form action={devLoginAction} className="mt-8 rounded-xl border border-dashed border-amber-400 bg-amber-50 p-4" data-testid="dev-login">
            <p className="text-sm font-semibold text-amber-900">{t("devTitle")}</p>
            <input type="hidden" name="next" value={next} />
            <label htmlFor="dev-email" className="label mt-2">
              Email
            </label>
            <input id="dev-email" name="email" type="email" list="dev-users" required className="input" defaultValue="buyer@ecospare.test" />
            <datalist id="dev-users">
              {["buyer@ecospare.test", "amine@ecospare.test", "sarra@ecospare.test", "mod@ecospare.test", "admin@ecospare.test"].map((e) => (
                <option key={e} value={e} />
              ))}
            </datalist>
            <button className="btn-secondary mt-3 w-full">{t("devSubmit")}</button>
          </form>
        )}
      </div>
    </div>
  );
}
