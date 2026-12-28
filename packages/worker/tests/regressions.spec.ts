import { applyD1Migrations, env, reset, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";

import { getSubmissionDetails } from "../src/moderation.js";
import { tokenHash } from "../src/provider-auth.js";
import { runDailyMaintenance } from "../src/maintenance.js";
import { reviewer } from "./access.js";

const BASE = "https://api.itafika.dev";
const PROVIDER = { authorization: "Bearer regression-provider-token", "content-type": "application/json" };

const get = (path: string, headers: HeadersInit = {}) => SELF.fetch(`${BASE}${path}`, { headers });
const post = (path: string, body: unknown, headers: HeadersInit = { "content-type": "application/json" }) =>
	SELF.fetch(`${BASE}${path}`, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
const errorCode = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;

// Every test starts from the same rows, so none depends on another.
beforeEach(async () => {
	await reset();
	await applyD1Migrations(env.itafika, env.TEST_MIGRATIONS);
	const zone = "INSERT OR IGNORE INTO zones (id, name, type, town, county) VALUES (?,?,?,?,?)";
	const rate =
		"INSERT OR IGNORE INTO rates (provider_id, origin_zone_id, destination_zone_id, base_cost_kes, cost_per_kg_kes, est_time, max_weight_kg, source) VALUES (?,?,?,?,?,?,?,?)";
	await env.itafika.batch([
		env.itafika.prepare(zone).bind("ZONE_NBI_CBD_01", "RNG Plaza", "cbd_hub", "Nairobi", "Nairobi"),
		env.itafika.prepare(zone).bind("ZONE_ELD_MAIN", "Eldoret Main Stage", "stage", "Eldoret", "Uasin Gishu"),
		env.itafika.prepare("INSERT OR IGNORE INTO modes (id, label, source) VALUES ('matatu_sacco', 'Matatu SACCO', 'test')"),
		env.itafika.prepare("INSERT OR IGNORE INTO providers (id, name, type) VALUES ('mololine', 'Mololine Sacco', 'matatu_sacco')"),
		env.itafika.prepare("INSERT OR IGNORE INTO providers (id, name, type) VALUES ('2nk', '2NK Sacco', 'matatu_sacco')"),
		env.itafika.prepare(rate).bind("mololine", "ZONE_NBI_CBD_01", "ZONE_ELD_MAIN", 500, 20, "5 hours", null, "test"),
		env.itafika
			.prepare("INSERT OR IGNORE INTO provider_accounts (id, provider_id, display_name, token_hash, status, created_at) VALUES (?,?,?,?,'active',?)")
			.bind("pa_00000000000000000000000a", "mololine", "Mololine desk", await tokenHash("regression-provider-token"), "2026-06-22T00:00:00.000Z"),
	]);
});

async function book(extra: Record<string, unknown> = {}): Promise<{ trackingId: string; taskId: string; shop: HeadersInit }> {
	const quoted = await post("/v1/quotes", { origin_zone_id: "ZONE_NBI_CBD_01", destination_zone_id: "ZONE_ELD_MAIN", package_weight_kg: 1 });
	const { quotes } = (await quoted.json()) as { quotes: { quote_id: string }[] };
	const res = await post("/v1/deliveries", { quote_id: quotes[0]!.quote_id, shop_order_ref: "ORDER-R", ...extra });
	expect(res.status).toBe(201);
	const { tracking_id, update_key } = (await res.json()) as { tracking_id: string; update_key: string };
	const shop = { "content-type": "application/json", authorization: `Bearer ${update_key}` };
	const task = await env.itafika.prepare("SELECT id FROM provider_booking_tasks WHERE delivery_tracking_id = ?").bind(tracking_id).first<{ id: string }>();
	return { trackingId: tracking_id, taskId: task!.id, shop };
}

const statuses = async (trackingId: string) => {
	const { history } = (await (await get(`/v1/deliveries/${trackingId}/track`)).json()) as { history: { status: string }[] };
	return history.map((event) => event.status);
};

async function submit(target: string, operation: string, payload: Record<string, unknown>): Promise<Response> {
	return post("/v1/submissions", { target, operation, payload, source: "desk call", submitted_by: "Asha" });
}

async function submitAndApprove(target: string, operation: string, payload: Record<string, unknown>): Promise<Response> {
	const created = await submit(target, operation, payload);
	expect(created.status).toBe(201);
	const { id } = (await created.json()) as { id: string };
	const current_row = (await getSubmissionDetails(env.itafika, id))?.current_row;
	return post(`/review/submissions/${id}/approve`, { current_row }, await reviewer());
}

describe("request handling", () => {
	it("answers unknown API paths with a JSON 404, not the portal page", async () => {
		const res = await get("/v1/nope");
		expect(res.status).toBe(404);
		expect(await errorCode(res)).toBe("not_found");
	});

	it.each(["null", "[]", "3"])("rejects a JSON body of %s with 400", async (body) => {
		expect((await post("/v1/quotes", body)).status).toBe(400);
	});

	it("rejects a weight too large to be a number", async () => {
		const res = await post("/v1/quotes", '{"origin_zone_id":"ZONE_NBI_CBD_01","destination_zone_id":"ZONE_ELD_MAIN","package_weight_kg":1e999}');
		expect(res.status).toBe(400);
	});

	it("rejects a malformed percent-encoded id with 400", async () => {
		expect((await get("/v1/deliveries/%E0%A4%A/track")).status).toBe(400);
	});

	it("searches with long and wildcard text", async () => {
		expect((await get(`/v1/zones/search?q=${"a".repeat(80)}`)).status).toBe(200);
		const { zones } = (await (await get("/v1/zones/search?q=%25")).json()) as { zones: unknown[] };
		expect(zones).toEqual([]);
	});

	it("puts the closest zone match first", async () => {
		await env.itafika.prepare("INSERT OR IGNORE INTO zones (id, name, type, town, county) VALUES ('ZONE_AAA_STG_01', 'Near Eldoret', 'stage', 'Aaa', 'Test')").run();
		const { zones } = (await (await get("/v1/zones/search?q=eldoret")).json()) as { zones: { id: string }[] };
		expect(zones[0]!.id).toBe("ZONE_ELD_MAIN");
	});
});

describe("booking", () => {
	it("refuses a handoff URL that is not http or https", async () => {
		const res = await post("/v1/deliveries", { quote_id: "qt_aaaaaaaaaaaaaaaaaaaaaaaa", shop_order_ref: "O", shop_handoff_url: "javascript:alert(1)" });
		expect(res.status).toBe(400);
	});

	it("does not store customer contact details (ADR 0025)", async () => {
		const { trackingId } = await book({ recipient: { name: "John", phone: "+254723456789", id_number: "123" }, instructions: "Call John" });
		const row = await env.itafika.prepare("SELECT recipient_name, recipient_phone, recipient_id_number, instructions FROM deliveries WHERE tracking_id = ?").bind(trackingId).first();
		expect(row).toEqual({ recipient_name: null, recipient_phone: null, recipient_id_number: null, instructions: null });
	});

	it("does not let the shop's events route bypass provider acceptance", async () => {
		const { trackingId, shop } = await book();
		for (const status of ["booking_confirmed", "delivery_cancelled"]) {
			const res = await post(`/v1/deliveries/${trackingId}/events`, { status }, shop);
			expect(res.status).toBe(409);
			expect(await errorCode(res)).toBe("invalid_task_state");
		}
		expect(await statuses(trackingId)).toEqual(["booking_requested"]);
	});

	it("does not accept an expired task", async () => {
		const { trackingId, taskId } = await book();
		await env.itafika.prepare("UPDATE provider_booking_tasks SET expires_at = '2026-01-01T00:00:00.000Z' WHERE id = ?").bind(taskId).run();
		expect((await post(`/v1/provider/bookings/${taskId}/accept`, {}, PROVIDER)).status).toBe(409);
		expect(await statuses(trackingId)).toEqual(["booking_requested"]);
	});

	it("records one answer when accept and reject arrive together", async () => {
		const { trackingId, taskId } = await book();
		const responses = await Promise.all([
			post(`/v1/provider/bookings/${taskId}/accept`, {}, PROVIDER),
			post(`/v1/provider/bookings/${taskId}/reject`, { note: "Full" }, PROVIDER),
			post(`/v1/provider/bookings/${taskId}/accept`, {}, PROVIDER),
		]);
		expect(responses.map((res) => res.status).sort()).toEqual([200, 409, 409]);
		expect(await statuses(trackingId)).toHaveLength(2);
	});

	it("cannot cancel a parcel after pickup, and refuses notes over 500 characters", async () => {
		const { trackingId, taskId, shop } = await book();
		await post(`/v1/provider/bookings/${taskId}/accept`, {}, PROVIDER);
		expect((await post(`/v1/provider/bookings/${taskId}/events`, { status: "package_picked", note: "x".repeat(501) }, PROVIDER)).status).toBe(400);
		expect((await post(`/v1/provider/bookings/${taskId}/events`, { status: "package_picked" }, PROVIDER)).status).toBe(200);
		expect((await post(`/v1/deliveries/${trackingId}/events`, { status: "delivery_cancelled" }, shop)).status).toBe(409);
	});
});

describe("moderation", () => {
	for (const [target, payload, correction] of [
		["zones", { id: "ZONE_ELD_MAIN", name: "New stage", type: "stage", town: "Eldoret", county: "Uasin Gishu" },
			"UPDATE zones SET hours = 'weekdays' WHERE id = 'ZONE_ELD_MAIN'"],
		["providers", { id: "mololine", name: "New name", type: "matatu_sacco" },
			"UPDATE providers SET max_size = '50 cm' WHERE id = 'mololine'"],
		["rates", { provider_id: "mololine", origin_zone_id: "ZONE_NBI_CBD_01", destination_zone_id: "ZONE_ELD_MAIN",
			base_cost_kes: 600, cost_per_kg_kes: 20, est_time: "5 hours", max_weight_kg: null, collection_type: "office_pickup", source: "test" },
			"UPDATE rates SET base_cost_kes = 550 WHERE provider_id = 'mololine'"],
	] as const) {
		it(`keeps stale ${target} updates pending until the reviewer checks the new row`, async () => {
			const { id } = await (await submit(target, "update", payload)).json() as { id: string };
			const headers = await reviewer();
			const path = `/review/submissions/${id}`;
			const snapshot = async () => (await (await get(path, headers)).json() as { current_row: object }).current_row;
			const current_row = await snapshot();
			expect((await post(path + "/approve", {}, headers)).status).toBe(409);
			await env.itafika.prepare(correction).run();
			const updated = await snapshot();
			const conflict = await post(path + "/approve", { current_row }, headers);
			expect(conflict.status).toBe(409);
			expect(await errorCode(conflict)).toBe("row_changed");
			expect(await snapshot()).toEqual(updated);
			expect(await env.itafika.prepare("SELECT status FROM submissions WHERE id = ?").bind(id).first("status")).toBe("pending");
			expect(await env.itafika.prepare("SELECT * FROM change_log WHERE submission_id = ?").bind(id).first()).toBeNull();
			expect((await post(path + "/approve", { current_row: updated }, headers)).status).toBe(200);
		});
	}

	it("lets only one of two suggestions replace the same reviewed row", async () => {
		const headers = await reviewer();
		const ids = await Promise.all(["A", "B"].map(async name => {
			const res = await submit("providers", "update", { id: "mololine", name, type: "matatu_sacco" });
			return (await res.json() as { id: string }).id;
		}));
		const current_row = await env.itafika.prepare("SELECT * FROM providers WHERE id = 'mololine'").first();
		const replies = await Promise.all(ids.map(id => post(`/review/submissions/${id}/approve`, { current_row }, headers)));
		expect(replies.map(r => r.status).sort()).toEqual([200, 409]);
		expect(await env.itafika.prepare("SELECT count(*) FROM change_log WHERE target = 'providers'").first("count(*)")).toBe(1);
	});


	it("accepts a mode with a null description, as the portal sends", async () => {
		expect((await submitAndApprove("modes", "create", { id: "tuk_tuk", label: "Tuk-tuk", description: null, source: "desk call" })).status).toBe(200);
	});

	it("can update zones and providers that use the original seed ids", async () => {
		const zone = { id: "ZONE_ELD_MAIN", name: "Eldoret Main Stage", type: "stage", town: "Eldoret", county: "Uasin Gishu", lat: 0.5143, lng: 35.2698 };
		expect((await submitAndApprove("zones", "update", zone)).status).toBe(200);
		expect((await submitAndApprove("providers", "update", { id: "2nk", name: "2NK Sacco", type: "matatu_sacco", reliability_score: null })).status).toBe(200);
		expect((await submit("zones", "create", { ...zone, id: "ZONE_KTL_MAIN" })).status).toBe(400);
	});

	it("rejects coordinates that are not numbers", async () => {
		const zone = { id: "ZONE_KTL_STG_01", name: "Kitale", type: "stage", town: "Kitale", county: "Trans Nzoia", lat: "1.01", lng: "35.0" };
		expect((await submit("zones", "create", zone)).status).toBe(400);
	});

	it("gives a newly approved town a freshness date (ADR 0011)", async () => {
		const zone = { id: "ZONE_KITALE_STG_01", name: "Kitale Stage", type: "stage", town: "Kitale", county: "Trans Nzoia", lat: null, lng: null };
		expect((await submitAndApprove("zones", "create", zone)).status).toBe(200);
		const row = await env.itafika.prepare("SELECT last_updated FROM freshness WHERE town = 'Kitale'").first<{ last_updated: string }>();
		expect(row?.last_updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
	});

	it("stores only known fields and opens submissions with odd ids", async () => {
		const rate = { provider_id: "a|b|c|d", origin_zone_id: "x", destination_zone_id: "y", base_cost_kes: 1, cost_per_kg_kes: 0, est_time: "1 hour", collection_type: "office_pickup", source: "s", junk: "z" };
		const created = (await (await submit("rates", "create", rate)).json()) as { id: string; payload: Record<string, unknown> };
		expect(created.payload).not.toHaveProperty("junk");
		expect((await get(`/review/submissions/${created.id}`, await reviewer())).status).toBe(200);
	});

	it("approves once when two reviewers act together, and honours the list limit", async () => {
		const { id } = (await (await submit("modes", "create", { id: "ferry", label: "Ferry", description: null, source: "s" })).json()) as { id: string };
		const headers = await reviewer();
		const results = await Promise.all([1, 2].map(() => post(`/review/submissions/${id}/approve`, {}, headers)));
		expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
		const { n } = (await env.itafika.prepare("SELECT count(*) AS n FROM change_log WHERE submission_id = ?").bind(id).first<{ n: number }>())!;
		expect(n).toBe(1);
		const { submissions } = (await (await get("/review/submissions?limit=1", await reviewer())).json()) as { submissions: unknown[] };
		expect(submissions).toHaveLength(1);
	});
});

describe("daily maintenance", () => {
	it("expires overdue tasks, cancels the delivery and applies retention once", async () => {
		const { trackingId, taskId } = await book();
		await env.itafika.batch([
			env.itafika.prepare("UPDATE provider_booking_tasks SET expires_at = '2026-01-01T00:00:00.000Z' WHERE id = ?").bind(taskId),
			env.itafika.prepare("UPDATE deliveries SET sender_name = 'Old name' WHERE tracking_id = ?").bind(trackingId),
			env.itafika.prepare("INSERT INTO submissions (id, target, operation, payload, source, submitted_by, status, submitted_at, reviewed_at) VALUES ('sub_old_ok','modes','create','{}','s','Asha','approved','2020-01-01T00:00:00.000Z','2020-01-02T00:00:00.000Z')"),
			env.itafika.prepare("INSERT INTO submissions (id, target, operation, payload, source, submitted_by, status, submitted_at, reviewed_at) VALUES ('sub_old_no','modes','create','{}','s','Asha','rejected','2020-01-01T00:00:00.000Z','2020-01-02T00:00:00.000Z')"),
			env.itafika.prepare("INSERT INTO provider_accounts (id, provider_id, display_name, token_hash, status, created_at, disabled_at) VALUES ('pa_old','mololine','Old desk','old-hash','disabled','2020-01-01T00:00:00.000Z','2020-01-01T00:00:00.000Z')"),
		]);
		const now = new Date().toISOString();
		expect(await runDailyMaintenance(env.itafika, now)).toMatchObject({
			expiredProviderTasks: 1,
			redactedDeliveries: 1,
			deletedRejectedSubmissions: 1,
			redactedApprovedSubmissions: 1,
			redactedProviderTokens: 1,
		});
		expect(await statuses(trackingId)).toEqual(["booking_requested", "delivery_cancelled"]);
		const detail = (await (await get("/review/submissions/sub_old_ok", await reviewer())).json()) as { submission: { payload: unknown; submitted_by: string } };
		expect(detail.submission.payload).toEqual({ redacted: true });
		expect(detail.submission.submitted_by).toBe("[redacted-retention]");
		expect(await runDailyMaintenance(env.itafika, now)).toMatchObject({ expiredProviderTasks: 0, redactedApprovedSubmissions: 0, redactedProviderTokens: 0 });
	});
});

describe("public submissions", () => {
	const stage = (name: string) => ({ id: "ZONE_NYERI_STG_481920", name, type: "stage", town: "Nyeri", county: "Nyeri", lat: null, lng: null });

	it("never lets two new places share an id", async () => {
		const first = await submit("zones", "create", stage("Stage A"));
		expect(first.status).toBe(201);
		const second = await submit("zones", "create", stage("Stage B"));
		expect(second.status).toBe(409);
		expect(await errorCode(second)).toBe("id_taken");
	});

	it("returns the first submission when the same place is sent again", async () => {
		const [first, again] = [await submit("zones", "create", stage("Stage A")), await submit("zones", "create", stage("Stage A"))];
		expect(again.status).toBe(201);
		expect(((await again.json()) as { id: string }).id).toBe(((await first.json()) as { id: string }).id);
	});

	it("refuses a place whose id is already in the data", async () => {
		expect((await submitAndApprove("zones", "create", stage("Stage A"))).status).toBe(200);
		expect(await errorCode(await submit("zones", "create", stage("Stage B")))).toBe("id_taken");
	});

	it("still accepts places after an old submission's text was removed", async () => {
		await env.itafika
			.prepare(
				"INSERT INTO submissions (id, target, operation, payload, source, submitted_by, status, submitted_at) VALUES ('sub_old','zones','create','[redacted-retention]','[redacted-retention]','[redacted-retention]','rejected','2026-01-01T00:00:00.000Z')",
			)
			.run();
		expect((await submit("zones", "create", stage("Stage A"))).status).toBe(201);
	});

	it("stops one address from flooding the review queue, and leaves others alone", async () => {
		const send = (address: string) =>
			post("/v1/submissions", { target: "modes", operation: "create", payload: { id: "tuk_tuk", label: "Tuk-tuk", description: null, source: "seen" }, source: "seen", submitted_by: "Asha" }, {
				"content-type": "application/json",
				"cf-connecting-ip": address,
			});
		const statuses = await Promise.all(Array.from({ length: 30 }, async () => (await send("203.0.113.7")).status));
		expect(statuses.filter((status) => status === 201)).toHaveLength(20);
		expect(statuses.filter((status) => status === 429)).toHaveLength(10);
		expect((await send("203.0.113.8")).status).toBe(201);
	});
});
