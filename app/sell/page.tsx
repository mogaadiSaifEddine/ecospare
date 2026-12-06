import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { getFees } from "@/lib/settings";
import { modelOptions } from "@/lib/listings/formData";
import { ListingForm } from "./ListingForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sell");
  return { title: t("title") };
}

export default async function SellPage() {
  const user = await requireUser("/sell");
  const [t, models, fees] = await Promise.all([getTranslations("sell"), modelOptions(), getFees()]);
  return (
    <div className="container-page max-w-3xl py-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="mt-1 text-slate-600">{t("subtitle")}</p>
      <div className="mt-6">
        <ListingForm models={models} fees={fees} defaultCity={user.city ?? undefined} />
      </div>
    </div>
  );
}
