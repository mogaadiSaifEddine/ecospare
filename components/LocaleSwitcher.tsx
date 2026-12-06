import { getLocale, getTranslations } from "next-intl/server";
import { setLocaleAction } from "@/app/(auth)/actions";

export async function LocaleSwitcher() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("nav")]);
  const next = locale === "fr" ? "en" : "fr";
  return (
    <form action={setLocaleAction}>
      <input type="hidden" name="locale" value={next} />
      <button className="btn-ghost px-2 uppercase" aria-label={t("switchLanguage")} lang={next}>
        {next}
      </button>
    </form>
  );
}
