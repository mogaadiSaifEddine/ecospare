import { config } from "dotenv";
// Tests always use the dedicated test database from .env.test.
config({ path: ".env.test", override: true, quiet: true });
config({ path: ".env", override: false, quiet: true });
process.env.RATE_LIMIT_DISABLED ??= "true";
