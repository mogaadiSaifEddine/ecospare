"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { magicLinkAction } from "../actions";

export function MagicLinkForm({ next }: { next: string }) {
  const t = useTranslations("login");
  const [state, action, pending] = useActionState(magicLinkAction, undefined);
  return (
    <form action={action} className="mt-6 space-y-3" noValidate>
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="email" className="label">
          {t("email")}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="input"
          aria-invalid={state?.error === "invalidEmail"}
          aria-describedby={state?.error ? "email-error" : undefined}
        />
        {state?.error && (
          <p id="email-error" role="alert" className="mt-1 text-sm text-red-700">
            {t(`errors.${state.error}`)}
          </p>
        )}
      </div>
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? t("sending") : t("magicLink")}
      </button>
    </form>
  );
}
