import { config } from "dotenv";
config({ path: ".env.test", override: false, quiet: true });
config({ path: ".env", override: false, quiet: true });
process.env.RATE_LIMIT_DISABLED ??= "true";
