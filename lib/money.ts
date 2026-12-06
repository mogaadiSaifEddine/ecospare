import { DEFAULT_FEES, type FeeSettings } from "./fees";

/**
 * All money math is done in integer millimes (1 TND = 1000 millimes) so we never
 * accumulate floating-point errors. Values cross the DB boundary as Decimal(12,3).
 */
export type Millimes = number;
type DecimalLike = { toString(): string } | number | string;

export function toMillimes(v: DecimalLike): Millimes {
  const n = typeof v === "number" ? v : Number(v.toString());
  if (!Number.isFinite(n)) throw new Error(`Invalid money value: ${String(v)}`);
  return Math.round(n * 1000);
}

/** Millimes → decimal string accepted by Prisma Decimal ("12.345"). */
export function toDecimalString(m: Millimes): string {
  const sign = m < 0 ? "-" : "";
  const abs = Math.abs(Math.round(m));
  return `${sign}${Math.floor(abs / 1000)}.${String(abs % 1000).padStart(3, "0")}`;
}

export function toTnd(m: Millimes): number {
  return Math.round(m) / 1000;
}

/** Display: "820 TND", "17,4 TND" (fr) — only shows decimals when needed. */
export function formatTnd(v: DecimalLike, locale = "fr"): string {
  const n = toTnd(toMillimes(v));
  const s = new Intl.NumberFormat(locale === "fr" ? "fr-TN" : "en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(n);
  return `${s} TND`;
}

const pct = (m: Millimes, p: number) => Math.round((m * p) / 100);

export function protectionFee(item: Millimes, fees: FeeSettings = DEFAULT_FEES): Millimes {
  return pct(item, fees.protectionPct) + toMillimes(fees.protectionFixedTnd);
}

export function commission(item: Millimes, fees: FeeSettings = DEFAULT_FEES): Millimes {
  return Math.max(pct(item, fees.commissionPct), toMillimes(fees.commissionMinTnd));
}

export function sellerNet(item: Millimes, fees: FeeSettings = DEFAULT_FEES): Millimes {
  return item - commission(item, fees);
}

export function shippingFor(delivery: "COURIER" | "MEETUP", fees: FeeSettings = DEFAULT_FEES): Millimes {
  return delivery === "COURIER" ? toMillimes(fees.shippingTnd) : 0;
}

export function codAllowed(item: Millimes, delivery: "COURIER" | "MEETUP", fees: FeeSettings = DEFAULT_FEES) {
  return delivery === "COURIER" && item < toMillimes(fees.codMaxTnd);
}

export type Quote = {
  item: Millimes;
  protectionFee: Millimes;
  shipping: Millimes;
  total: Millimes; // what the buyer pays
  commission: Millimes; // taken from the seller at payout
  sellerNet: Millimes; // what the seller receives
};

export function quote(item: Millimes, delivery: "COURIER" | "MEETUP", fees: FeeSettings = DEFAULT_FEES): Quote {
  if (!Number.isInteger(item) || item <= 0) throw new Error("Item price must be a positive amount");
  const protection = protectionFee(item, fees);
  const shipping = shippingFor(delivery, fees);
  const comm = commission(item, fees);
  return {
    item,
    protectionFee: protection,
    shipping,
    total: item + protection + shipping,
    commission: comm,
    sellerNet: item - comm,
  };
}

export type PriceVerdict = "GREAT" | "FAIR" | "HIGH" | "UNKNOWN";

/** Price-guide verdict. HIGH (warning) when more than 10% above the guide price. */
export function priceVerdict(price: DecimalLike, guide: DecimalLike | null | undefined) {
  const p = toMillimes(price);
  const g = guide == null ? 0 : toMillimes(guide);
  if (g <= 0) return { verdict: "UNKNOWN" as PriceVerdict, ratio: null, diffPct: null };
  const ratio = p / g;
  const diffPct = Math.round((ratio - 1) * 100);
  const verdict: PriceVerdict = ratio > 1.1 ? "HIGH" : ratio < 0.9 ? "GREAT" : "FAIR";
  return { verdict, ratio, diffPct };
}

/** Median of values in millimes (used for guide price recomputation). */
export function median(values: Millimes[]): Millimes | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}
