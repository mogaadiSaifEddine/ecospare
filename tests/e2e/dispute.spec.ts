import { expect, test, type Browser, type Page } from "@playwright/test";
import { USERS, expectOrderStatus, newUserPage, payWithMock } from "./helpers";

/** Buyer purchases with a meet-up, the seller enters the handover code, the buyer opens a dispute. */
async function disputedOrder(browser: Browser, buyerEmail: string, sellerEmail: string, query: string, model: RegExp) {
  const buyer = await newUserPage(browser, buyerEmail);
  await buyer.goto(`/browse?q=${encodeURIComponent(query)}`);
  await buyer.getByRole("link", { name: model }).first().click();
  await buyer.getByTestId("buy-button").click();
  await buyer.getByText("Remise en main propre").click();
  await buyer.getByText("Wallet mobile").click();
  await payWithMock(buyer);
  await expectOrderStatus(buyer, "PAID");
  const code = (await buyer.getByTestId("handover-code").textContent())!.trim();
  const orderUrl = buyer.url().split("?")[0];

  const seller = await newUserPage(browser, sellerEmail);
  await seller.goto(orderUrl);
  await seller.getByLabel("Code de remise de l'acheteur").fill(code);
  await seller.getByTestId("handover-button").click();
  await expectOrderStatus(seller, "DELIVERED");

  await buyer.reload();
  await buyer.getByLabel("Type de problème").selectOption("NOT_WORKING");
  await buyer.getByLabel("Décrivez le problème").fill("Artefacts à l'écran dès le démarrage, testée sur deux PC.");
  await buyer.getByTestId("dispute-submit").click();
  await expectOrderStatus(buyer, "DISPUTED");
  return { buyer, seller, orderUrl };
}

async function resolve(mod: Page, decision: "REFUND" | "RELEASE", note: string) {
  await mod.goto("/admin/disputes");
  const card = mod.getByTestId("dispute-card").first();
  await card.getByLabel(decision === "REFUND" ? "Rembourser l'acheteur" : "Libérer le paiement au vendeur").check();
  await card.getByLabel(/Motif de la décision/).fill(note);
  await card.getByTestId("resolve-submit").click();
  await expect(mod.getByText("Rien à traiter")).toBeVisible();
}

test("a moderator refunds the buyer and the listing is relisted", async ({ browser }) => {
  const { buyer, seller, orderUrl } = await disputedOrder(browser, USERS.buyer, USERS.youssef, "RX 6600", /Radeon RX 6600/);
  const mod = await newUserPage(browser, USERS.mod);
  await resolve(mod, "REFUND", "Vidéo concluante : la carte est défectueuse.");

  await buyer.goto(orderUrl);
  await expectOrderStatus(buyer, "REFUNDED");
  await expect(buyer.getByTestId("dispute-panel")).toContainText("l'acheteur est remboursé");
  await seller.goto(orderUrl);
  await expect(seller.getByTestId("payout-status")).toContainText("Aucun versement");
  await buyer.goto("/browse?q=RX+6600");
  await expect(buyer.getByRole("status")).toContainText("1 annonce");

  await mod.goto("/admin/audit");
  await expect(mod.getByRole("cell", { name: "refund.issued" }).first()).toBeVisible();
});

test("a moderator releases the payment to the seller", async ({ browser }) => {
  const { seller, orderUrl } = await disputedOrder(browser, USERS.buyer2, USERS.sarra, "NV2", /NV2 1TB/);
  const mod = await newUserPage(browser, USERS.mod);
  await resolve(mod, "RELEASE", "Pièce conforme, test vendeur concluant.");
  await seller.goto(orderUrl);
  await expectOrderStatus(seller, "COMPLETED");
  // 195 − 7% (13.65) = 181.35
  await expect(seller.getByTestId("seller-net")).toHaveText(/181,35 TND/);
  await expect(seller.getByTestId("payout-status")).toContainText("Versé le");
});
