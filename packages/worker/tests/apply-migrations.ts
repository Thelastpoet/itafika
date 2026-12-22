import { applyD1Migrations, env } from "cloudflare:test";

// Each test file gets its own empty local database.
await applyD1Migrations(env.itafika, env.TEST_MIGRATIONS);
