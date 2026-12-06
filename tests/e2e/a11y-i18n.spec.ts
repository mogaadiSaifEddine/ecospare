import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { USERS, login } from "./helpers";

async function expectNoSeriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
}

test("key pages have no serious accessibility violations", async ({ page }) => {
  for (const path of ["/", "/browse", "/login"]) {
    await page.goto(path);
    await expectNoSeriousViolations(page);
  }
  await page.goto("/browse?q=ryzen");
  await page.getByRole("link", { name: /Ryzen/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectNoSeriousViolations(page);
  await login(page, USERS.buyer);
  await page.goto("/sell");
  await expectNoSeriousViolations(page);
});

test("switches between French and English", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Les pièces PC d'occasion");
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Used PC parts");
  await page.goto("/browse");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("All listings");
  await page.getByRole("button", { name: "Passer en français" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
});

test("PWA manifest is served", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m.short_name).toBe("Ecospare");
  expect(m.icons.length).toBeGreaterThanOrEqual(2);
});
