import type { PaymentMethod } from "@prisma/client";
import { CodProvider, MockProvider } from "./mock";
import { KonnectProvider } from "./konnect";
import type { PaymentProvider } from "./types";

const instances = new Map<string, PaymentProvider>();

export function providerByName(name: string): PaymentProvider {
  let p = instances.get(name);
  if (!p) {
    if (name === "mock") p = new MockProvider();
    else if (name === "konnect") p = new KonnectProvider();
    else if (name === "cod") p = new CodProvider();
    else throw new Error(`Unknown payment provider: ${name}`);
    instances.set(name, p);
  }
  return p;
}

/** Online provider from PAYMENT_PROVIDER (default mock); COD always uses the cash provider. */
export function providerFor(method: PaymentMethod): PaymentProvider {
  if (method === "COD") return providerByName("cod");
  return providerByName(process.env.PAYMENT_PROVIDER === "konnect" ? "konnect" : "mock");
}

export * from "./types";
