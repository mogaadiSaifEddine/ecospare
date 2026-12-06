import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { getFees } from "@/lib/settings";
import { FeesForm } from "./FeesForm";

export default async function FeesPage() {
  await requireRole(["ADMIN"]);
  const [t, fees] = await Promise.all([getTranslations("admin"), getFees()]);
  return (
    <section className="card max-w-2xl p-4" aria-labelledby="fees-h">
      <h2 id="fees-h" className="text-lg font-bold">{t("fees.title")}</h2>
      <p className="text-sm text-slate-600">{t("fees.help")}</p>
      <FeesForm fees={fees} />
    </section>
  );
}
