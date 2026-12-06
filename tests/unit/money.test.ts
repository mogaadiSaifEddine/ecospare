import { describe, expect, it } from "vitest";
import { commission, protectionFee, quote, toDecimalString, toMillimes, priceVerdict, median, codAllowed, formatTnd } from "@/lib/money";

describe("money", () => {
  it("converts to/from millimes without float drift", () => {
    expect(toMillimes("17.4")).toBe(17400);
    expect(toMillimes(0.1 + 0.2)).toBe(300);
    expect(toDecimalString(17400)).toBe("17.400");
    expect(toDecimalString(5)).toBe("0.005");
  });

  it("buyer protection = 2% + 1 TND", () => {
    expect(protectionFee(toMillimes(820))).toBe(toMillimes(17.4));
    expect(protectionFee(toMillimes(55))).toBe(toMillimes(2.1));
  });

  it("commission = 7% with a 3 TND minimum", () => {
    expect(commission(toMillimes(820))).toBe(toMillimes(57.4));
    expect(commission(toMillimes(25))).toBe(toMillimes(3));
    expect(commission(toMillimes(42.857))).toBe(3000);
  });

  it("quotes courier and meetup orders", () => {
    const c = quote(toMillimes(820), "COURIER");
    expect(c.total).toBe(toMillimes(820 + 17.4 + 8));
    expect(c.sellerNet).toBe(toMillimes(820 - 57.4));
    const m = quote(toMillimes(820), "MEETUP");
    expect(m.shipping).toBe(0);
    expect(m.total).toBe(toMillimes(837.4));
  });

  it("rejects non-positive prices", () => {
    expect(() => quote(0, "COURIER")).toThrow();
  });

  it("allows COD only for courier items under 150 TND", () => {
    expect(codAllowed(toMillimes(149.999), "COURIER")).toBe(true);
    expect(codAllowed(toMillimes(150), "COURIER")).toBe(false);
    expect(codAllowed(toMillimes(50), "MEETUP")).toBe(false);
  });

  it("warns when price is more than 10% above the guide", () => {
    expect(priceVerdict(902, 820).verdict).toBe("FAIR"); // exactly +10%
    expect(priceVerdict(903, 820).verdict).toBe("HIGH");
    expect(priceVerdict(700, 820).verdict).toBe("GREAT");
    expect(priceVerdict(100, null).verdict).toBe("UNKNOWN");
  });

  it("computes medians", () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1000, 2000])).toBe(1500);
  });

  it("formats TND", () => {
    expect(formatTnd(820, "en")).toBe("820 TND");
    expect(formatTnd("17.4", "en")).toBe("17.4 TND");
  });
});
