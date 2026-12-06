import { expect, test } from "@playwright/test";
import { USERS, expectOrderStatus, login, newUserPage, payWithMock } from "./helpers";

test("browse → buy → ship → deliver → confirm, and the seller sees the net payout", async ({ page, browser }) => {
  await login(page, USERS.buyer);

  // Find the part
  await page.goto("/");
  await page.getByRole("search").first().getByRole("searchbox").fill("RTX 3070");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/browse\?q=RTX/);
  await expect(page.getByRole("status")).toContainText("1 annonce");
  await page.getByRole("link", { name: /GeForce RTX 3070/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("RTX 3070");
  await expect(page.getByTestId("price-verdict")).toContainText("Cote Ecospare");

  // Checkout with courier + card
  await page.getByTestId("buy-button").click();
  await page.getByLabel("Adresse de livraison").fill("12 rue de Marseille, 1000 Tunis");
  // 1190 + 2% + 1 (24.8) + 8 = 1222.8
  await expect(page.getByTestId("checkout-total")).toHaveText(/1\s?222,8 TND/);
  await payWithMock(page);
  await expectOrderStatus(page, "PAID");
  const orderUrl = page.url().split("?")[0];

  // Seller ships
  const seller = await newUserPage(browser, USERS.sarra);
  await seller.goto(orderUrl);
  await seller.getByLabel("Numéro de suivi du coursier").fill("RR123456789TN");
  await seller.getByTestId("ship-button").click();
  await expectOrderStatus(seller, "SHIPPED");

  // Buyer receives and confirms
  await page.reload();
  await expect(page.getByTestId("tracking-number")).toHaveText("RR123456789TN");
  await page.getByTestId("received-button").click();
  await expectOrderStatus(page, "DELIVERED");
  await expect(page.getByTestId("release-info")).toContainText("pour confirmer ou ouvrir un litige");
  page.once("dialog", (d) => d.accept());
  await page.getByTestId("confirm-button").click();
  await expectOrderStatus(page, "COMPLETED");

  // Review the seller
  await page.getByRole("radio", { name: "4 sur 5" }).check({ force: true });
  await page.getByLabel("Commentaire (facultatif)").fill("Carte conforme, merci !");
  await page.getByTestId("review-submit").click();
  await expect(page.getByTestId("my-review")).toContainText("Carte conforme");

  // Seller sees net payout: 1190 − 7% (83.3) = 1106.7, paid out (established seller)
  await seller.reload();
  await expectOrderStatus(seller, "COMPLETED");
  await expect(seller.getByTestId("seller-net")).toHaveText(/1\s?106,7 TND/);
  await expect(seller.getByTestId("payout-status")).toContainText("Versé le");

  // The listing is now sold
  await page.goto("/browse?q=RTX+3070");
  await expect(page.getByRole("status")).toContainText("Aucune annonce");
});

test("failed payment keeps the listing available", async ({ page }) => {
  await login(page, USERS.buyer2);
  await page.goto("/browse?q=barracuda");
  await page.getByRole("link", { name: /BarraCuda/ }).first().click();
  await page.getByTestId("buy-button").click();
  await page.getByText("Remise en main propre").click();
  await page.getByTestId("pay-button").click();
  await page.getByTestId("mock-fail").click();
  await expectOrderStatus(page, "CANCELLED");
  await page.goto("/browse?q=barracuda");
  await expect(page.getByRole("status")).toContainText("1 annonce");
});
