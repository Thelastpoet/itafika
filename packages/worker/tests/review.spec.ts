import { env, SELF } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";

import { createSubmission } from "../src/moderation.js";
import { accessToken, reviewer, strangerKeys } from "./access.js";

const BASE = "https://api.itafika.dev";
const open = (path: string, token?: string) =>
	SELF.fetch(`${BASE}${path}`, { headers: token ? { "cf-access-jwt-assertion": token } : {} });

let id = "";
beforeAll(async () => {
	const payload = { id: "tuk_tuk", label: "Tuk-tuk", description: null, source: "seen it" };
	const created = await createSubmission(
		env.itafika,
		{ target: "modes", operation: "create", payload, source: "seen it", submitted_by: "Asha" },
		new Date().toISOString(),
	);
	id = created!.id;
});

describe("who can open the review page", () => {
	it("refuses the page and every action without a Cloudflare Access sign-in", async () => {
		for (const path of ["/review", "/review/", "/review/submissions", `/review/submissions/${id}`, "/review/change-log"]) {
			expect((await open(path)).status, path).toBe(401);
		}
		for (const action of ["approve", "reject"]) {
			const res = await SELF.fetch(`${BASE}/review/submissions/${id}/${action}`, { method: "POST", headers: { origin: BASE }, body: '{"note":"x"}' });
			expect(res.status, action).toBe(401);
		}
	});

	it("opens with a valid sign-in, and is never cached or framed", async () => {
		const page = await open("/review", await accessToken());
		expect(page.status).toBe(200);
		expect(await page.text()).toContain('id="root"');
		expect(page.headers.get("cache-control")).toBe("no-store");
		expect(page.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
		expect((await open("/review/submissions", await accessToken())).status).toBe(200);
	});

	it("refuses a token that is forged, expired, for another app or team, or has no person", async () => {
		const now = Math.floor(Date.now() / 1000);
		const [header, , signature] = (await accessToken()).split(".");
		const [, otherClaims] = (await accessToken({ email: "stranger@example.com" })).split(".");
		const refused: Record<string, string> = {
			"another key": await accessToken({}, { keys: strangerKeys }),
			"an unknown key id": await accessToken({}, { header: { kid: "key-2" } }),
			"changed claims": `${header}.${otherClaims}.${signature}`,
			"no signature": `${header}.${otherClaims}.`,
			"alg none": await accessToken({}, { header: { alg: "none" } }),
			expired: await accessToken({ exp: now - 1 }),
			"no expiry": await accessToken({ exp: undefined }),
			"not valid yet": await accessToken({ nbf: now + 600 }),
			"another app": await accessToken({ aud: ["other-app"] }),
			"another team": await accessToken({ iss: "https://other.example.com" }),
			"a service token": await accessToken({ email: undefined }),
			nonsense: "a.b.c",
		};
		for (const [name, token] of Object.entries(refused)) {
			expect((await open("/review/submissions", token)).status, name).toBe(401);
		}
	});

	it("no longer lists or approves suggestions at the public address", async () => {
		const headers = await reviewer();
		expect((await SELF.fetch(`${BASE}/v1/submissions`, { headers })).status).toBe(405);
		expect((await SELF.fetch(`${BASE}/v1/submissions/${id}/approve`, { method: "POST", headers, body: "{}" })).status).toBe(404);
		expect((await SELF.fetch(`${BASE}/v1/change-log`, { headers })).status).toBe(404);
	});
});

describe("reviewing", () => {
	const approve = async (headers: Record<string, string>) =>
		SELF.fetch(`${BASE}/review/submissions/${id}/approve`, { method: "POST", headers, body: "{}" });

	it("refuses an approval sent from another website", async () => {
		expect((await approve(await reviewer("https://evil.example.com"))).status).toBe(403);
		const { origin: _origin, ...withoutOrigin } = await reviewer();
		expect((await approve(withoutOrigin)).status).toBe(403);
	});

	it("records the signed-in email as the reviewer", async () => {
		const res = await approve(await reviewer());
		expect(res.status).toBe(200);
		expect(((await res.json()) as { reviewed_by: string }).reviewed_by).toBe("reviewer@example.com");
	});
});
