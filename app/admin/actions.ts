"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actionStaff } from "@/lib/auth/session";
import { toActionError, type ActionResult } from "@/lib/errors";
import { CATEGORIES } from "@/lib/catalog";
import { DEFAULT_FEES } from "@/lib/fees";
import { moderateListing, reviewMessage, setBanned, setUserRole, updateFees, upsertCatalogModel } from "@/lib/admin/service";
import { resolveDispute, markDeliveredBySystem } from "@/lib/orders/service";
import { reviewIdVerification } from "@/lib/trust/verification";

async function guard(fn: () => Promise<unknown>, paths: string[]): Promise<ActionResult> {
  try {
    await fn();
    paths.forEach((p) => revalidatePath(p));
    return { ok: true };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: "VALIDATION" };
    return toActionError(e);
  }
}
const id = z.string().min(1).max(40);

export async function reviewMessageAction(messageId: string) {
  return guard(async () => reviewMessage(await actionStaff(), id.parse(messageId)), ["/admin/moderation", "/admin"]);
}

export async function moderateListingAction(listingId: string, action: "REMOVE" | "REVOKE_TESTED" | "RESTORE_TESTED" | "DISMISS") {
  return guard(
    async () => moderateListing(await actionStaff(), id.parse(listingId), z.enum(["REMOVE", "REVOKE_TESTED", "RESTORE_TESTED", "DISMISS"]).parse(action)),
    ["/admin/moderation", "/admin", `/listing/${listingId}`],
  );
}

export async function resolveDisputeAction(orderId: string, formData: FormData) {
  return guard(async () => {
    const staff = await actionStaff();
    const data = z
      .object({ decision: z.enum(["REFUND", "RELEASE"]), notes: z.string().trim().min(3).max(2000), relist: z.enum(["on"]).optional() })
      .parse({ decision: formData.get("decision"), notes: formData.get("notes"), relist: formData.get("relist") ?? undefined });
    await resolveDispute(staff, id.parse(orderId), data.decision, data.notes, data.relist === "on");
  }, ["/admin/disputes", "/admin", `/orders/${orderId}`]);
}

export async function forceDeliverAction(orderId: string) {
  return guard(async () => {
    const staff = await actionStaff();
    await markDeliveredBySystem(id.parse(orderId), "STAFF", staff.id);
  }, ["/admin/disputes", `/orders/${orderId}`]);
}

export async function reviewIdAction(userId: string, approve: boolean) {
  return guard(async () => reviewIdVerification(await actionStaff(), id.parse(userId), z.boolean().parse(approve)), ["/admin/users", "/admin"]);
}

export async function setRoleAction(userId: string, role: string) {
  return guard(async () => setUserRole(await actionStaff(["ADMIN"]), id.parse(userId), z.enum(["USER", "MODERATOR", "ADMIN"]).parse(role)), ["/admin/users"]);
}

export async function setBannedAction(userId: string, banned: boolean) {
  return guard(async () => setBanned(await actionStaff(["ADMIN"]), id.parse(userId), z.boolean().parse(banned)), ["/admin/users"]);
}

const specValue = z.union([z.string().max(100), z.number(), z.boolean()]);
export async function saveCatalogModelAction(modelId: string | null, formData: FormData) {
  return guard(async () => {
    const admin = await actionStaff(["ADMIN"]);
    let specs: unknown = {};
    try {
      specs = JSON.parse(String(formData.get("specs") || "{}"));
    } catch {
      throw new z.ZodError([]);
    }
    const input = z
      .object({
        category: z.enum(CATEGORIES as [string, ...string[]]),
        brand: z.string().trim().min(1).max(40),
        name: z.string().trim().min(1).max(100),
        guidePriceTnd: z.coerce.number().positive().max(100_000),
        specs: z.record(z.string().max(40), specValue).refine((o) => Object.keys(o).length <= 30),
      })
      .parse({ category: formData.get("category"), brand: formData.get("brand"), name: formData.get("name"), guidePriceTnd: formData.get("guidePriceTnd"), specs });
    await upsertCatalogModel(admin, modelId ? id.parse(modelId) : null, input as never);
  }, ["/admin/catalog", "/sell"]);
}

export async function saveFeesAction(formData: FormData) {
  return guard(async () => {
    const admin = await actionStaff(["ADMIN"]);
    const n = (max: number) => z.coerce.number().min(0).max(max);
    const fees = z
      .object({
        commissionPct: n(50), commissionMinTnd: n(1000), protectionPct: n(50), protectionFixedTnd: n(1000), shippingTnd: n(1000),
        codMaxTnd: n(100_000), releaseHours: z.coerce.number().int().min(1).max(24 * 30), newSellerHoldHours: z.coerce.number().int().min(0).max(24 * 30),
        newSellerSalesThreshold: z.coerce.number().int().min(0).max(100),
      })
      .parse(Object.fromEntries(Object.keys(DEFAULT_FEES).map((k) => [k, formData.get(k)])));
    await updateFees(admin, fees);
  }, ["/admin/fees", "/sell", "/"]);
}
