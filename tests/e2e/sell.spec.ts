import { expect, test } from "@playwright/test";
import { USERS, login, photo } from "./helpers";

test("sell → publish with evidence → listing is marked Tested", async ({ page }) => {
  await login(page, USERS.ines);
  await page.goto("/sell");
  await page.getByText("Processeurs", { exact: true }).click();
  await page.getByLabel("Modèle", { exact: true }).selectOption({ label: "Intel Core i5-12400F" });
  await expect(page.getByLabel("Caractéristiques du modèle")).toContainText("LGA1700");
  await page.getByText("Bon état", { exact: true }).click();

  // Price guide warning (> 10% above 420) and live net payout
  await page.getByLabel("Prix de vente").fill("480");
  await expect(page.getByTestId("price-warning")).toContainText("14 % au-dessus de la cote");
  await page.getByLabel("Prix de vente").fill("400");
  await expect(page.getByTestId("price-warning")).toHaveCount(0);
  await expect(page.getByTestId("net-payout")).toHaveText(/372 TND/);

  await page.getByLabel("Ville").selectOption("Sousse");
  await page.getByLabel("Utilisation").fill("1 an, jamais overclocké");
  // Evidence rows are pre-filled with the CPU hints
  await page.locator("#ev-value-0").fill("Cinebench R23 : 12 100 pts");
  await expect(page.getByText("Votre annonce aura le badge « Testée »")).toBeVisible();

  // Publishing without photos fails validation
  await page.getByRole("button", { name: "Publier l'annonce" }).click();
  await expect(page.getByText("Ajoutez au moins 3 photos.")).toBeVisible();

  await page.getByTestId("photo-input").setInputFiles([await photo("front.jpg", 40), await photo("back.jpg", 120), await photo("serial.jpg", 200)]);
  await expect(page.getByText("3 / 8 photos")).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Montre le numéro de série").nth(2).check();
  await page.getByRole("button", { name: "Publier l'annonce" }).click();

  await expect(page).toHaveURL(/\/listing\/.+published=1/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Intel Core i5-12400F");
  await expect(page.getByText("Testée").first()).toBeVisible();
  await expect(page.getByText("Cinebench R23 : 12 100 pts")).toBeVisible();

  // Visible in browse with the "tested only" filter
  await page.goto("/browse?category=CPU&tested=1&city=Sousse");
  await expect(page.getByRole("link", { name: "Intel Core i5-12400F" })).toBeVisible();
});

test("a moderator can revoke the Tested badge", async ({ browser }) => {
  const ctx = await browser.newContext({ locale: "fr-FR" });
  const mod = await ctx.newPage();
  await login(mod, USERS.mod);
  await mod.goto("/browse?q=970+evo");
  await mod.getByRole("link", { name: /970 EVO Plus/ }).first().click();
  await expect(mod.getByText("Testée").first()).toBeVisible();
  await mod.getByTestId("revoke-tested").click();
  await expect(mod.getByText("Le badge « Testée » a été retiré par la modération.")).toBeVisible();
});
