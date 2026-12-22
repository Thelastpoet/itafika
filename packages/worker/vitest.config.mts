import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [
		cloudflareTest(async () => ({
			// Never let the tests reach a hosted database or bucket, even if wrangler.jsonc
			// marks one as remote.
			remoteBindings: false,
			wrangler: { configPath: "./wrangler.jsonc" },
			miniflare: {
				bindings: {
					TEST_MIGRATIONS: await readD1Migrations(fileURLToPath(new URL("migrations", import.meta.url))),
					ACCESS_TEAM_DOMAIN: "https://team.example.com",
					ACCESS_AUD: "review-app",
					PUBLIC_SITE_URL: "https://site.example.com",
				},
			},
		})),
	],
	test: {
		testTimeout: 30000,
		setupFiles: ["./tests/apply-migrations.ts"],
	},
});
