import { execSync } from "node:child_process";
import { config } from "dotenv";

/** Applies migrations to the test database once per run (integration tests). */
export default function setup() {
  config({ path: ".env.test", override: true, quiet: true });
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Refusing to run integration tests against a non-test database");
  execSync("npx prisma migrate deploy", { stdio: "ignore", env: process.env });
}
