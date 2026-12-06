import type { PaymentMethod } from "@prisma/client";

export type CheckoutInput = {
  paymentId: string;
  orderId: string;
  amount: number; // millimes
  method: PaymentMethod;
  description: string;
  returnUrl: string; // where the gateway sends the buyer back
  webhookUrl: string; // where the gateway notifies us
  buyer: { name?: string | null; email?: string | null; phone?: string | null };
};

export type WebhookEvent = {
  providerRef: string;
  status: "succeeded" | "failed";
  amount: number | null; // millimes, when the provider reports it
  raw: unknown;
};

export class InvalidWebhookError extends Error {
  constructor(msg = "INVALID_WEBHOOK") {
    super(msg);
  }
}

/** Payment gateway abstraction. We never see or store card data: buyers pay on the provider's page. */
export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: CheckoutInput): Promise<{ providerRef: string; redirectUrl: string }>;
  /** Verifies authenticity (signature or server-side lookup) and normalises the event. Throws InvalidWebhookError. */
  parseWebhook(rawBody: string, headers: Headers, query: URLSearchParams): Promise<WebhookEvent>;
  refund(providerRef: string, amount: number): Promise<{ ref: string }>;
  payout(input: { orderId: string; sellerId: string; amount: number }): Promise<{ ref: string }>;
}
