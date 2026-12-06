import { expect, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";

export const USERS = {
  buyer: "buyer@ecospare.test",
  buyer2: "buyer2@ecospare.test",
  amine: "amine@ecospare.test",
  sarra: "sarra@ecospare.test",
  youssef: "youssef@ecospare.test",
  ines: "ines@ecospare.test",
  mod: "mod@ecospare.test",
  admin: "admin@ecospare.test",
};

/** Signs in through the dev-only instant login (enabled for the E2E server). */
export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByTestId("dev-login").getByLabel("Email").fill(email);
  await page.getByTestId("dev-login").getByRole("button").click();
  await expect(page).not.toHaveURL(/\/login/);
}

export async function newUserPage(browser: Browser, email: string) {
  const ctx = await browser.newContext({ locale: "fr-FR", viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await login(page, email);
  return page;
}

export async function expectOrderStatus(page: Page, status: string) {
  await expect(page.getByTestId("order-status")).toHaveAttribute("data-status", status);
}

/** Generated JPEG photos for upload tests. */
export async function photo(name: string, hue: number) {
  const buffer = await sharp({ create: { width: 1000, height: 750, channels: 3, background: { r: hue, g: 140, b: 255 - hue } } }).jpeg().toBuffer();
  return { name, mimeType: "image/jpeg", buffer };
}

/** Pays on the mock gateway from the checkout page. */
export async function payWithMock(page: Page) {
  await page.getByTestId("pay-button").click();
  await expect(page).toHaveURL(/\/pay\/mock\//);
  await page.getByTestId("mock-pay").click();
  await expect(page).toHaveURL(/\/orders\//);
}
