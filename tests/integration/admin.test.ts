import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { getStats, moderateListing, setBanned, setUserRole, updateFees, upsertCatalogModel } from "@/lib/admin/service";
import { getFees } from "@/lib/settings";
import { DEFAULT_FEES } from "@/lib/fees";
import { reportListing } from "@/lib/trust/verification";
import { makeListing, makeModel, makeUser, resetDb } from "./helpers";

describe("admin", () => {
  let admin: Awaited<ReturnType<typeof makeUser>>, mod: Awaited<ReturnType<typeof makeUser>>, user: Awaited<ReturnType<typeof makeUser>>;
  beforeEach(async () => {
    await resetDb();
    admin = await makeUser({ role: "ADMIN" });
    mod = await makeUser({ role: "MODERATOR" });
    user = await makeUser();
  });

  it("moderators can revoke Tested and remove reported listings; actions are audited", async () => {
    const l = await makeListing(user.id, (await makeModel()).id, { tested: true });
    await prisma.listing.update({ where: { id: l.id }, data: { evidence: [{ label: "SMART", value: "90%" }] } });
    await reportListing(await makeUser(), l.id, "Faux résultats");
    await expect(moderateListing(user, l.id, "REMOVE")).rejects.toThrow(/FORBIDDEN/);
    await moderateListing(mod, l.id, "REVOKE_TESTED");
    let fresh = await prisma.listing.findUniqueOrThrow({ where: { id: l.id } });
    expect(fresh.tested).toBe(false);
    expect(fresh.testedRevokedAt).not.toBeNull();
    expect(fresh.flagged).toBe(false);
    expect(await prisma.report.count({ where: { status: "OPEN" } })).toBe(0);
    await moderateListing(mod, l.id, "RESTORE_TESTED");
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: l.id } })).tested).toBe(true);
    await moderateListing(mod, l.id, "REMOVE");
    fresh = await prisma.listing.findUniqueOrThrow({ where: { id: l.id } });
    expect(fresh.status).toBe("REMOVED");
    expect(await prisma.auditLog.count({ where: { actorId: mod.id } })).toBeGreaterThanOrEqual(3);
  });

  it("only admins change roles, ban users, edit the catalog and fees", async () => {
    await expect(setUserRole(mod, user.id, "ADMIN")).rejects.toThrow(/FORBIDDEN/);
    await expect(setUserRole(admin, admin.id, "USER")).rejects.toThrow(/CANNOT_CHANGE_SELF/);
    await setUserRole(admin, user.id, "MODERATOR");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).role).toBe("MODERATOR");

    const l = await makeListing(user.id, (await makeModel()).id);
    await setBanned(admin, user.id, true);
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: l.id } })).status).toBe("REMOVED");

    await expect(upsertCatalogModel(mod, null, { category: "GPU", brand: "AMD", name: "RX 7600", guidePriceTnd: 900, specs: {} })).rejects.toThrow(/FORBIDDEN/);
    const m = await upsertCatalogModel(admin, null, { category: "GPU", brand: "AMD", name: "RX 7600", guidePriceTnd: 900, specs: { vram: "8 GB" } });
    await expect(upsertCatalogModel(admin, null, { category: "GPU", brand: "AMD", name: "RX 7600", guidePriceTnd: 900, specs: {} })).rejects.toThrow(/CATALOG_DUPLICATE/);
    await upsertCatalogModel(admin, m.id, { category: "GPU", brand: "AMD", name: "Radeon RX 7600", guidePriceTnd: 880.5, specs: {} });
    expect((await prisma.catalogModel.findUniqueOrThrow({ where: { id: m.id } })).guidePriceTnd.toString()).toBe("880.5");

    await expect(updateFees(mod, { ...DEFAULT_FEES, commissionPct: 5 })).rejects.toThrow(/FORBIDDEN/);
    await updateFees(admin, { ...DEFAULT_FEES, commissionPct: 5, shippingTnd: 7 });
    expect((await getFees()).commissionPct).toBe(5);
    expect(await prisma.auditLog.count({ where: { action: "settings.fees_updated" } })).toBe(1);
  });

  it("computes stats", async () => {
    const s = await getStats();
    expect(s.users).toBe(3);
    expect(s.gmvAll).toBe(0);
    expect(s.disputeRate).toBe(0);
  });
});
