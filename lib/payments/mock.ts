import { randomUUID } from "node:crypto";
import { z } from "zod";
import { InvalidWebhookError, type CheckoutInput, type PaymentProvider } from "./types";
import { sign, verify } from "./signature";

export const MOCK_SIGNATURE_HEADER = "x-mock-signature";
const secret = () => process.env.MOCK_WEBHOOK_SECRET || "";

const bodySchema = z.object({ ref: z.string().min(1), status: z.enum(["succeeded", "failed"]), amount: z.number().int().nonnegative() });

/**
 * Default provider for development and tests. The "gateway" is our own /pay/mock/[paymentId] page,
 * which sends a signed webhook exactly like a real gateway would.
 */
export class MockProvider implements PaymentProvider {
  readonly name = "mock";
  async createCheckout(input: CheckoutInput) {
    const providerRef = `mock_${randomUUID()}`;
    return { providerRef, redirectUrl: `/pay/mock/${input.paymentId}` };
  }
  /** Builds a signed webhook (used by the mock gateway page and tests). */
  static buildWebhook(ref: string, status: "succeeded" | "failed", amount: number) {
    const body = JSON.stringify({ ref, status, amount });
    return { body, headers: new Headers({ "content-type": "application/json", [MOCK_SIGNATURE_HEADER]: sign(body, secret()) }) };
  }
  async parseWebhook(rawBody: string, headers: Headers) {
    if (!verify(rawBody, headers.get(MOCK_SIGNATURE_HEADER), secret())) throw new InvalidWebhookError("BAD_SIGNATURE");
    let parsed;
    try {
      parsed = bodySchema.parse(JSON.parse(rawBody));
    } catch {
      throw new InvalidWebhookError("BAD_BODY");
    }
    return { providerRef: parsed.ref, status: parsed.status, amount: parsed.amount, raw: parsed };
  }
  async refund(providerRef: string) {
    return { ref: `mock_refund_${providerRef}` };
  }
  async payout(input: { orderId: string }) {
    return { ref: `mock_payout_${input.orderId}_${Date.now()}` };
  }
}

/** Cash on delivery: no gateway. The courier collects cash at delivery (payment becomes HELD then). */
export class CodProvider implements PaymentProvider {
  readonly name = "cod";
  async createCheckout(input: CheckoutInput) {
    return { providerRef: `cod_${input.paymentId}`, redirectUrl: `/orders/${input.orderId}` };
  }
  async parseWebhook(): Promise<never> {
    throw new InvalidWebhookError("COD_HAS_NO_WEBHOOK");
  }
  async refund(providerRef: string) {
    return { ref: `cod_refund_${providerRef}` };
  }
  async payout(input: { orderId: string }) {
    return { ref: `cod_payout_${input.orderId}_${Date.now()}` };
  }
}
