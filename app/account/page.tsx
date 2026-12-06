import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { CITIES } from "@/lib/catalog";
import { ProfileForm, PhoneVerify, IdVerify } from "./AccountClient";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: t("title") };
}

export default async function AccountPage() {
  const user = await requireUser("/account");
  const t = await getTranslations("account");
  return (
    <div className="container-page max-w-2xl space-y-6 py-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <section className="card p-4" aria-labelledby="profile-h">
        <h2 id="profile-h" className="text-lg font-bold">{t("profile")}</h2>
        <p className="text-sm text-slate-600">{user.email}</p>
        <ProfileForm name={user.name ?? ""} city={user.city ?? ""} cities={[...CITIES]} />
      </section>
      <section className="card p-4" aria-labelledby="phone-h">
        <h2 id="phone-h" className="text-lg font-bold">{t("phone")}</h2>
        {user.phoneVerifiedAt ? (
          <p className="mt-2 text-sm"><span className="badge bg-brand-100 text-brand-900">✓ {t("verified")}</span> {user.phone}</p>
        ) : (
          <PhoneVerify defaultPhone={user.phone ?? ""} />
        )}
      </section>
      <section className="card p-4" aria-labelledby="id-h">
        <h2 id="id-h" className="text-lg font-bold">{t("idTitle")}</h2>
        <p className="mt-1 text-sm text-slate-600">{t("idHelp")}</p>
        {user.idVerificationStatus === "APPROVED" ? (
          <p className="mt-2"><span className="badge bg-sky-100 text-sky-900">✓ {t("idApproved")}</span></p>
        ) : user.idVerificationStatus === "PENDING" ? (
          <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900" data-testid="id-pending">{t("idPending")}</p>
        ) : (
          <>
            {user.idVerificationStatus === "REJECTED" && <p className="mt-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">{t("idRejected")}</p>}
            <IdVerify />
          </>
        )}
      </section>
    </div>
  );
}
