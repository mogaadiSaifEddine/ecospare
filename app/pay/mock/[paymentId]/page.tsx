import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { formatTnd, toMillimes } from "@/lib/money";
import { MockProvider } from "@/lib/payments/mock";
import { handlePaymentWebhook } from "@/lib/orders/service";

export const metadata: Metadata = { title: "Mock payment", robots: { index: false } };

/**
 * Simulated payment gateway (MockProvider). It sends a signed webhook through the same
 * code path a real provider would use. Unavailable when PAYMENT_PROVIDER=konnect.
 */
export default async function MockPayPage({ params }: { params: Promise<{ paymentId: string }> }) {
  if (process.env.PAYMENT_PROVIDER === "konnect") notFound();
  const { paymentId } = await params;
  const user = await requireUser(`/pay/mock/${paymentId}`);
  const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { order: { include: { listing: { include: { model: true } } } } } });
  if (!payment || payment.provider !== "mock" || payment.order.buyerId !== user.id) notFound();
  if (payment.status !== "PENDING") redirect(`/orders/${payment.orderId}`);
  const [t, locale] = await Promise.all([getTranslations("mockPay"), getLocale()]);

  async function complete(formData: FormData) {
    "use server";
    const outcome = formData.get("outcome") === "fail" ? "failed" : "succeeded";
    const p = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const wh = MockProvider.buildWebhook(p.providerRef!, outcome, toMillimes(p.amountTnd));
    await handlePaymentWebhook("mock", wh.body, wh.headers, new URLSearchParams()).catch((e) => console.error(e));
    redirect(`/orders/${p.orderId}?payment=${outcome}`);
  }

  return (
    <div className="container-page max-w-md py-10">
      <div className="card overflow-hidden">
        <div className="bg-slate-900 p-4 text-white">
          <p className="text-xs uppercase tracking-widest text-slate-400">{t("gateway")}</p>
          <p className="mt-1 text-3xl font-bold" data-testid="mock-amount">{formatTnd(payment.amountTnd, locale)}</p>
          <p className="text-sm text-slate-300">{payment.order.listing.model.brand} {payment.order.listing.model.name}</p>
        </div>
        <div className="space-y-3 p-4">
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t("notice")}</p>
          <form action={complete} className="space-y-2">
            <button name="outcome" value="ok" className="btn-primary w-full" data-testid="mock-pay">{t("pay")}</button>
            <button name="outcome" value="fail" className="btn-secondary w-full" data-testid="mock-fail">{t("fail")}</button>
          </form>
        </div>
      </div>
    </div>
  );
}
