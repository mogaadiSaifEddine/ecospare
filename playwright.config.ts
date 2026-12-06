import { defineConfig, devices } from "@playwright/test";
import { config } from "dotenv";

const e2e = config({ path: ".env.e2e", quiet: true }).parsed ?? {};
const PORT = Number(process.env.E2E_PORT ?? 3200);
const BASE = `http://localhost:${PORT}`;

/**
 * E2E suite: builds the app, migrates + reseeds a dedicated database (.env.e2e), and runs against
 * `next start`. Tests share seeded data, so they run serially.
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE,
    locale: "fr-FR",
    trace: "off",
    ...(process.env.PW_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } } : {}),
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } }, testIgnore: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: `npx prisma migrate deploy && npx tsx prisma/seed.ts && npx next build && npx next start -p ${PORT}`,
    url: `${BASE}/api/health`,
    timeout: 300_000,
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "pipe",
    env: {
      ...e2e,
      AUTH_URL: BASE,
      APP_URL: BASE,
      AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-e2e",
      AUTH_TRUST_HOST: "true",
      AUTH_DEV_LOGIN: "true",
      E2E_TEST: "true",
      RATE_LIMIT_DISABLED: "true",
      PAYMENT_PROVIDER: "mock",
      MOCK_WEBHOOK_SECRET: "e2e-webhook-secret",
      CRON_SECRET: "e2e-cron-secret",
      LOCAL_STORAGE_DIR: ".data/e2e-uploads",
      OTP_MOCK_FIXED: "true",
    },
  },
});
