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
		for (const path of ["/review", "/review/", "/review/submissions", `/review/submissions/${id}`, "/review/change-log", "/review/rates/remove", "/review/reports", "/review/empty-searches"]) {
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

describe("removing a listed price", () => {
	/** The row as the review page has it. */
	const listed = async (limit: number | null) => (await env.itafika.prepare("SELECT * FROM rates WHERE provider_id = 'gone' AND max_weight_kg IS ?").bind(limit).first())!;
	const remove = async (body: object, headers?: Record<string, string>) =>
		SELF.fetch(`${BASE}/review/rates/remove`, { method: "POST", headers: headers ?? (await reviewer()), body: JSON.stringify(body) });
	const limits = async () =>
		(await env.itafika.prepare("SELECT max_weight_kg FROM rates WHERE provider_id = 'gone' ORDER BY max_weight_kg").all<{ max_weight_kg: number | null }>()).results.map((r) => r.max_weight_kg);

	beforeAll(async () => {
		const rate = (limit: string, cost: number) =>
			env.itafika.prepare(
				`INSERT INTO rates (provider_id, origin_zone_id, destination_zone_id, base_cost_kes, cost_per_kg_kes, est_time, max_weight_kg, source) VALUES ('gone','RM_A','RM_B',${cost},0,'today',${limit},'test')`,
			);
		await env.itafika.batch([
			env.itafika.prepare("INSERT INTO modes (id, label, source) VALUES ('rm_bus', 'Bus', 'test')"),
			env.itafika.prepare("INSERT INTO providers (id, name, type) VALUES ('gone', 'Gone', 'rm_bus')"),
			env.itafika.prepare("INSERT INTO zones (id, name, type, town) VALUES ('RM_A', 'A', 'stage', 'A'), ('RM_B', 'B', 'stage', 'B')"),
			rate("5", 200),
			rate("10", 300),
			rate("NULL", 400),
		]);
	});

	it("needs a sign-in, the review page, a reason and an exact weight limit", async () => {
		const rate = await listed(5);
		const body = { rate, note: "They no longer offer it" };
		expect((await remove(body, { origin: BASE })).status).toBe(401);
		expect((await remove(body, await reviewer("https://evil.example.com"))).status).toBe(403);
		expect((await remove({ ...body, note: "" })).status).toBe(400);
		expect((await remove({ rate: { ...rate, max_weight_kg: undefined }, note: "x" })).status).toBe(400);
		expect((await remove({ note: "x" })).status).toBe(400);
		expect((await remove({ ...body, rate: { ...rate, collection_type: undefined } })).status).toBe(400);
		expect((await remove({ ...body, rate: { ...rate, collection_type: "door_delivery" } })).status).toBe(404);
		expect((await remove({ ...body, rate: { ...rate, max_weight_kg: 7 } })).status).toBe(404);
		expect(await limits()).toEqual([null, 5, 10]);
	});

	it("keeps a price that another reviewer corrected after this one opened it", async () => {
		const seen = await listed(10);
		await env.itafika.prepare("UPDATE rates SET base_cost_kes = 320, checked_on = '2026-12-28' WHERE provider_id = 'gone' AND max_weight_kg = 10").run();
		const res = await remove({ rate: seen, note: "The price is wrong" });
		expect(res.status).toBe(409);
		expect(await res.json()).toMatchObject({ error: { code: "rate_changed" } });
		// The same price checked again is also newer than what the reviewer saw.
		expect((await remove({ rate: { ...seen, base_cost_kes: 320 }, note: "The price is wrong" })).status).toBe(409);
		expect(await listed(10)).toMatchObject({ base_cost_kes: 320 });
		expect(await env.itafika.prepare("SELECT count(*) AS n FROM change_log WHERE operation = 'delete'").first()).toEqual({ n: 0 });
	});

	it("removes only that weight's price, and logs what it was and who removed it", async () => {
		const five = await listed(5);
		expect((await remove({ rate: five, note: "They no longer offer it" })).status).toBe(200);
		expect(await limits()).toEqual([null, 10]);
		expect((await remove({ rate: await listed(null), note: "The price is wrong" })).status).toBe(200);
		expect(await limits()).toEqual([10]);
		expect((await remove({ rate: five, note: "again" })).status).toBe(404);

		const res = await SELF.fetch(`${BASE}/review/change-log?target=rates&row_key=${encodeURIComponent("gone|RM_A|RM_B|5|office_pickup")}`, { headers: await reviewer() });
		const { changes } = (await res.json()) as { changes: object[] };
		expect(changes).toHaveLength(1);
		expect(changes[0]).toMatchObject({ operation: "delete", before: { base_cost_kes: 200 }, after: null, source: "They no longer offer it", changed_by: "reviewer@example.com" });
	});
});
