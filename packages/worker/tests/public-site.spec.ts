import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

import { accessToken } from "./access.js";

const open = (url: string, headers: HeadersInit = {}) => SELF.fetch(url, { headers, redirect: "manual" });
const API = "https://api.itafika.dev";

describe("the contribution pages", () => {
	it("send people from the API address to the website", async () => {
		for (const path of ["/", "/contribute", "/contribute/", "/contribute/rate?from=x"]) {
			const res = await open(`${API}${path}`);
			expect(res.status, path).toBe(302);
			expect(res.headers.get("location"), path).toBe(`https://site.example.com${path}`);
		}
	});

	it("are shown on the website, its previews and in local development", async () => {
		for (const origin of ["https://site.example.com", "https://preview.site.example.com", "http://localhost:8787"]) {
			const res = await open(`${origin}/contribute/rate`);
			expect(res.status, origin).toBe(200);
			expect(await res.text(), origin).toContain('id="root"');
		}
		expect((await open("https://notsite.example.com/contribute")).status).toBe(302);
	});

	it("never redirect the API or the review page", async () => {
		expect((await open(`${API}/v1/modes`)).status).toBe(200);
		expect((await open(`${API}/review`, { "cf-access-jwt-assertion": await accessToken() })).status).toBe(200);
	});
});
