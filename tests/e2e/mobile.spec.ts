import { expect, test } from "@playwright/test";

test("mobile: bottom navigation with 44px tap targets", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Navigation mobile" });
  await expect(nav).toBeVisible();
  for (const link of await nav.getByRole("link").all()) {
    const box = (await link.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  await nav.getByRole("link", { name: "Parcourir" }).click();
  await expect(page).toHaveURL(/\/browse/);
  await page.getByText("Filtres", { exact: true }).click();
  await expect(page.getByRole("form", { name: "Filtres" }).first()).toBeVisible();
});
