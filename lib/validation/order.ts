import { z } from "zod";

export const checkoutSchema = z
  .object({
    listingId: z.string().min(1).max(40),
    delivery: z.enum(["COURIER", "MEETUP"]),
    paymentMethod: z.enum(["CARD", "EDINAR", "WALLET", "COD"]),
    shippingAddress: z.string().trim().max(300).optional(),
    phone: z.string().trim().max(20).optional(),
    offerId: z.string().max(40).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.delivery === "COURIER") {
      if (!v.shippingAddress || v.shippingAddress.length < 8) ctx.addIssue({ code: "custom", path: ["shippingAddress"], message: "address" });
      if (!v.phone || !/^\+?[0-9 ]{8,15}$/.test(v.phone)) ctx.addIssue({ code: "custom", path: ["phone"], message: "phone" });
    }
    if (v.paymentMethod === "COD" && v.delivery !== "COURIER") ctx.addIssue({ code: "custom", path: ["paymentMethod"], message: "codCourierOnly" });
  });

export const trackingSchema = z.string().trim().min(4, { error: "tracking" }).max(40, { error: "tracking" }).regex(/^[A-Za-z0-9-]+$/, { error: "tracking" });
export const handoverCodeSchema = z.string().trim().regex(/^\d{4}$/, { error: "code" });
