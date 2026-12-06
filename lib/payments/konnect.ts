import { z } from "zod";
import { InvalidWebhookError, type CheckoutInput, type PaymentProvider } from "./types";

/**
 * Konnect (konnect.network) — Tunisian gateway: bank cards, e-Dinar, Konnect wallet.
 *
 * STUB: shaped after Konnect's v2 API (init-payment + webhook GET ?payment_ref=…), but not yet
 * tested against their sandbox. Konnect webhooks are not signed: authenticity is established by
 * fetching the payment from the API with our secret key, which is what parseWebhook does.
 * Payouts and refunds are done from the Konnect dashboard for now (see README).
 */
export class KonnectProvider implements PaymentProvider {
  readonly name = "konnect";
  private api = process.env.KONNECT_API_URL || "https://api.konnect.network/api/v2";
  private key = process.env.KONNECT_API_KEY || "";
  private wallet = process.env.KONNECT_WALLET_ID || "";

  private ensureConfigured() {
    if (!this.key || !this.wallet) throw new Error("Konnect is not configured (KONNECT_API_KEY, KONNECT_WALLET_ID)");
  }

  async createCheckout(input: CheckoutInput) {
    this.ensureConfigured();
    const res = await fetch(`${this.api}/payments/init-payment`, {
      method: "POST",
      headers: { "x-api-key": this.key, "content-type": "application/json" },
      body: JSON.stringify({
        receiverWalletId: this.wallet,
        token: "TND",
        amount: input.amount, // Konnect amounts are in millimes for TND
        type: "immediate",
        description: input.description.slice(0, 280),
        acceptedPaymentMethods: input.method === "EDINAR" ? ["e-DINAR"] : input.method === "WALLET" ? ["wallet"] : ["bank_card"],
        lifespan: 30,
        checkoutForm: false,
        addPaymentFeesToAmount: false,
        firstName: input.buyer.name?.split(" ")[0],
        email: input.buyer.email ?? undefined,
        phoneNumber: input.buyer.phone ?? undefined,
        orderId: input.orderId,
        webhook: input.webhookUrl,
        successUrl: input.returnUrl,
        failUrl: input.returnUrl,
      }),
    });
    if (!res.ok) throw new Error(`Konnect init-payment failed: ${res.status}`);
    const data = z.object({ payUrl: z.string().url(), paymentRef: z.string() }).parse(await res.json());
    return { providerRef: data.paymentRef, redirectUrl: data.payUrl };
  }

  async parseWebhook(_raw: string, _headers: Headers, query: URLSearchParams) {
    this.ensureConfigured();
    const ref = query.get("payment_ref");
    if (!ref || !/^[a-zA-Z0-9_-]{6,64}$/.test(ref)) throw new InvalidWebhookError("MISSING_REF");
    const res = await fetch(`${this.api}/payments/${encodeURIComponent(ref)}`, { headers: { "x-api-key": this.key } });
    if (!res.ok) throw new InvalidWebhookError("LOOKUP_FAILED");
    const data = z
      .object({ payment: z.object({ status: z.string(), amount: z.number().optional() }) })
      .parse(await res.json());
    const status = data.payment.status === "completed" ? "succeeded" : "failed";
    return { providerRef: ref, status, amount: data.payment.amount ?? null, raw: data } as const;
  }

  async refund(providerRef: string): Promise<{ ref: string }> {
    // TODO: Konnect refund API once available on our account; until then refunds are processed manually.
    return { ref: `konnect_manual_refund_${providerRef}` };
  }

  async payout(input: { orderId: string }): Promise<{ ref: string }> {
    // TODO: automate wallet transfers to sellers; manual bank transfer for the MVP.
    return { ref: `konnect_manual_payout_${input.orderId}` };
  }
}
