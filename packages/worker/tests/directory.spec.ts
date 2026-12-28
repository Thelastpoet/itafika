import { SELF, env } from "cloudflare:test";
import type { Directory, EmptySearch, PriceReport, Quote, TownDetails, TransporterDetails, Zone } from "@itafika/core";
import { beforeAll, describe, expect, it } from "vitest";

import { runDailyMaintenance } from "../src/maintenance.js";
import { approveSubmission, getSubmissionDetails, createSubmission, type SubmissionInput } from "../src/moderation.js";
import { reviewer } from "./access.js";

const BASE = "https://api.itafika.dev";
const NOW = "2026-12-28T10:00:00.000Z";

const get = async <T>(path: string, headers?: Record<string, string>) => {
	const res = await SELF.fetch(BASE + path, { headers });
	return { status: res.status, body: (await res.json()) as T };
};
const post = async (path: string, body: unknown, headers: Record<string, string> = {}) =>
	SELF.fetch(BASE + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

const quotes = async (more: object): Promise<Quote[]> => {
	const res = await post("/v1/quotes", { origin_zone_id: "NBO", package_weight_kg: 2, ...more });
	expect(res.status).toBe(200);
	return ((await res.json()) as { quotes: Quote[] }).quotes;
};

/** Sends a suggestion and approves it. */
async function change(target: SubmissionInput["target"], operation: SubmissionInput["operation"], payload: Record<string, unknown>) {
	const submission = await createSubmission(env.itafika, { target, operation, payload, source: "test", submitted_by: "Asha" }, NOW);
	return submission && (await approveSubmission(env.itafika, submission.id, "reviewer", null, NOW, (await getSubmissionDetails(env.itafika, submission.id))?.current_row));
}

beforeAll(async () => {
	const rate = (provider: string, from: string, to: string, cost: number, limit: number, collection: string) =>
		env.itafika
			.prepare(
				"INSERT INTO rates (provider_id, origin_zone_id, destination_zone_id, base_cost_kes, cost_per_kg_kes, est_time, max_weight_kg, collection_type, source) VALUES (?,?,?,?,0,'today',?,?,'test')",
			)
			.bind(provider, from, to, cost, limit, collection);
	await env.itafika.batch([
		env.itafika.prepare(
			`INSERT INTO zones (id, name, type, town, county, lat, lng) VALUES
			 ('NBO', 'City office', 'cbd_hub', 'Nairobi', 'Nairobi', -1.28, 36.82),
			 ('NBO_2', 'Westlands office', 'stage', 'Nairobi', 'Nairobi', NULL, NULL),
			 ('MUR', 'Main office', 'stage', 'Murang''a', 'Murang''a', NULL, NULL),
			 ('MUR_EST', 'Estate', 'residential_area', 'Murang''a', 'Murang''a', NULL, NULL),
			 ('LAMU', 'Jetty', 'stage', 'Lamu', NULL, NULL, NULL)`,
		),
		env.itafika.prepare("INSERT INTO modes (id, label, source) VALUES ('bus', 'Bus', 'test')"),
		env.itafika.prepare("INSERT INTO providers (id, name, type, not_accepted) VALUES ('coach', 'Coach', 'bus', 'liquids'), ('idle', 'Idle', 'bus', NULL)"),
		rate("coach", "NBO", "MUR", 300, 5, "office_pickup"),
		rate("coach", "NBO", "MUR", 450, 20, "office_pickup"),
		rate("coach", "NBO", "MUR", 700, 20, "door_delivery"),
		rate("coach", "NBO", "MUR_EST", 700, 20, "door_delivery"),
	]);
});

describe("office and door prices on one route (ADR 0041)", () => {
	it("shows both, and one never hides the other", async () => {
		const both = await quotes({ destination_zone_id: "MUR" });
		expect(both.map((q) => [q.collection_type, q.estimated_cost_kes, q.delivery_point?.zone_id])).toEqual([
			["office_pickup", 300, undefined],
			["door_delivery", 700, "MUR"],
		]);
	});

	it("adds each door in the town only when the shop asks", async () => {
		expect((await quotes({ destination_town: "muranga" })).map((q) => q.collection_type)).toEqual(["office_pickup"]);
		const all = await quotes({ destination_town: "muranga", include_door_delivery: true });
		expect(all.map((q) => q.delivery_point?.name)).toEqual([undefined, "Main office", "Estate"]);
		expect((await post("/v1/quotes", { origin_zone_id: "NBO", destination_town: "muranga", package_weight_kg: 2, include_door_delivery: "yes" })).status).toBe(400);
	});

	it("books a door found by town, for that door", async () => {
		const door = (await quotes({ destination_town: "muranga", include_door_delivery: true })).find((q) => q.delivery_point?.zone_id === "MUR_EST")!;
		const booked = await post("/v1/deliveries", { quote_id: door.quote_id, shop_order_ref: "ORDER-1" });
		expect(booked.status).toBe(201);
		// Everything the customer was shown comes back, such as whose door, the source and the weight limit.
		expect(((await booked.json()) as { quote: Quote }).quote).toEqual(door);
		expect(door).toMatchObject({ delivery_point: { name: "Estate" }, price_source: { text: "test" }, max_weight_kg: 20, not_accepted: ["liquids"] });
		const saved = await env.itafika.prepare("SELECT destination_zone_id AS id FROM quotes WHERE quote_id = ?").bind(door.quote_id).first();
		expect(saved).toEqual({ id: "MUR_EST" });
	});

	it("corrects only the price for the same way to collect, and shows a contributor both", async () => {
		const payload = { provider_id: "coach", origin_zone_id: "NBO", destination_zone_id: "MUR", base_cost_kes: 800, cost_per_kg_kes: 0, est_time: "today", max_weight_kg: 20, collection_type: "door_delivery", source: "test" };
		expect(await change("rates", "create", payload)).toMatchObject({ ok: false, reason: "row_exists" });
		expect(await change("rates", "update", payload)).toMatchObject({ ok: true });
		const { body } = await get<{ prices: object[] }>("/v1/listed-price?provider_id=coach&origin_zone_id=NBO&destination_zone_id=MUR");
		expect(body.prices).toMatchObject([
			{ max_weight_kg: 5, base_cost_kes: 300, collection_type: "office_pickup" },
			{ max_weight_kg: 20, base_cost_kes: 450, collection_type: "office_pickup" },
			{ max_weight_kg: 20, base_cost_kes: 800, collection_type: "door_delivery" },
		]);
	});
});

describe("place details (ADR 0042)", () => {
	const place = { id: "NBO", name: "City office", type: "cbd_hub", town: "Nairobi", county: "Nairobi" };
	const listed = async () => (await get<{ zones: Zone[] }>("/v1/zones/search?q=city%20office")).body.zones[0]!;

	it("are kept on the place with the day they were checked, and shown on quotes", async () => {
		expect(await change("zones", "update", { ...place, phone: "+254 722 000 000", hours: "Mon-Fri 8:00-17:00", directions: "Ground floor" })).toMatchObject({ ok: true });
		expect(await listed()).toMatchObject({ phone: "0722000000", hours: "Mon-Fri 8:00-17:00", directions: "Ground floor", checked_on: { phone: "2026-12-28", hours: "2026-12-28", directions: "2026-12-28" }, coordinates: { lat: -1.28, lng: 36.82 } });
		const [quote] = await quotes({ destination_town: "muranga" });
		expect(quote!.drop_off_point).toEqual({ zone_id: "NBO", name: "City office", town: "Nairobi", phone: "0722000000", hours: "Mon-Fri 8:00-17:00", directions: "Ground floor" });
	});

	it("stay when a correction leaves them out, and go when it sends null", async () => {
		await change("zones", "update", { ...place, hours: null });
		const zone = await listed();
		expect(zone.phone).toBe("0722000000");
		expect(zone).not.toHaveProperty("hours");
	});

	it("keep the day each one was checked, so a new phone number doesn't make old directions look new", async () => {
		await env.itafika.prepare("UPDATE zones SET directions_checked_on = '2025-01-01', phone_checked_on = '2025-01-01' WHERE id = 'NBO'").run();
		await change("zones", "update", { ...place, phone: "0733000000" });
		expect((await listed()).checked_on).toEqual({ directions: "2025-01-01", phone: "2026-12-28" });
		await change("zones", "update", { ...place, name: "City office", phone: "0722000000" });
	});

	it("must have a real phone number", async () => {
		expect(await change("zones", "update", { ...place, phone: "ask Asha" })).toBeNull();
	});
});

describe("what a transporter takes (ADR 0043)", () => {
	const coach = { id: "coach", name: "Coach", type: "bus" };

	it("tells taken, refused and unknown apart, and believes a refusal", async () => {
		await change("providers", "update", { ...coach, accepted: "documents;liquids", max_size: "60 cm on each side" });
		const [quote] = await quotes({ destination_town: "muranga" });
		expect(quote).toMatchObject({ accepted: ["documents"], not_accepted: ["liquids"], max_size: "60 cm on each side" });
	});

	it("keeps a condition apart from a plain yes, and doesn't leave the transporter out for it", async () => {
		await change("providers", "update", { ...coach, accepted: "documents;fragile", accepted_with_conditions: "fragile: Pack it in a box ;liquids:Declare them" });
		const [quote] = await quotes({ destination_town: "muranga", package_type: "Fragile" });
		expect(quote).toMatchObject({ accepted: ["documents"], accepted_with_conditions: [{ package_type: "fragile", condition: "Pack it in a box" }], not_accepted: ["liquids"] });
		expect(await change("providers", "update", { ...coach, accepted_with_conditions: "fragile" })).toBeNull();
		const { body } = await get<TransporterDetails>("/v1/directory/transporters/coach");
		expect(body.accepted_with_conditions).toHaveLength(1);
	});

	it("leaves a score alone that a correction doesn't mention", async () => {
		await env.itafika.prepare("UPDATE providers SET reliability_score = 0.8 WHERE id = 'coach'").run();
		await change("providers", "update", { ...coach, accepted: "documents" });
		expect(await env.itafika.prepare("SELECT reliability_score AS score FROM providers WHERE id = 'coach'").first()).toEqual({ score: 0.8 });
		expect(await change("providers", "update", { ...coach, accepted: "Documents, please" })).toBeNull();
	});
});

describe("the directory (ADR 0044)", () => {
	it("lists every town and transporter with how much we have", async () => {
		const { body } = await get<Directory>("/v1/directory");
		expect(body.towns).toEqual([
			{ town: "Lamu", transporters: 0, offices: 0 },
			{ town: "Murang'a", county: "Murang'a", transporters: 1, offices: 1 },
			{ town: "Nairobi", county: "Nairobi", transporters: 1, offices: 1 },
		]);
		expect(body.transporters).toEqual([
			{ id: "coach", name: "Coach", type: "bus", towns: 2 },
			{ id: "idle", name: "Idle", type: "bus", towns: 0 },
		]);
	});

	it("describes a town, however it is written", async () => {
		const { body } = await get<TownDetails>("/v1/directory/towns/muranga");
		expect(body).toMatchObject({ town: "Murang'a", transporters: [{ id: "coach", name: "Coach" }], sends_to: [], receives_from: ["Nairobi"] });
		expect(body.places.map(({ id, transporters }) => [id, transporters])).toEqual([
			["MUR_EST", [{ name: "Coach", services: ["door_delivery"] }]],
			["MUR", [{ name: "Coach", services: ["collection", "door_delivery"] }]],
		]);
	});

	it("describes a transporter", async () => {
		const { body } = await get<TransporterDetails>("/v1/directory/transporters/coach");
		expect(body).toMatchObject({ name: "Coach", max_weight_kg: 20, not_accepted: ["liquids"] });
		expect(body.places.map(({ id, services }) => [id, services])).toEqual([
			["MUR_EST", ["door_delivery"]],
			["MUR", ["collection", "door_delivery"]],
			["NBO", ["drop_off"]],
		]);
	});

	it("doesn't call a place an office when a rider only goes there", async () => {
		await env.itafika.batch([
			env.itafika.prepare("INSERT INTO zones (id, name, type, town) VALUES ('KAREN', 'Karen', 'residential_area', 'Karen'), ('RONGAI', 'Rongai', 'residential_area', 'Rongai')"),
			env.itafika.prepare("INSERT INTO providers (id, name, type) VALUES ('rider', 'Rider', 'bus')"),
			env.itafika.prepare(
				"INSERT INTO rates (provider_id, origin_zone_id, destination_zone_id, base_cost_kes, cost_per_kg_kes, est_time, collection_type, drop_off_type, source) VALUES ('rider','KAREN','RONGAI',200,0,'today','door_delivery','shop_pickup','test')",
			),
		]);
		const { towns } = (await get<Directory>("/v1/directory")).body;
		expect(towns.filter(({ town }) => ["Karen", "Rongai"].includes(town))).toEqual([
			{ town: "Karen", transporters: 1, offices: 0 },
			{ town: "Rongai", transporters: 1, offices: 0 },
		]);
		const { places } = (await get<TransporterDetails>("/v1/directory/transporters/rider")).body;
		expect(places.map(({ id, services }) => [id, services])).toEqual([["KAREN", ["sender_pickup"]], ["RONGAI", ["door_delivery"]]]);
	});

	it("gives away no price, and answers 404 for anything unknown", async () => {
		for (const path of ["", "/towns/nairobi", "/transporters/coach"]) {
			expect(JSON.stringify((await get(`/v1/directory${path}`)).body), path).not.toMatch(/cost|source|kes|300|450|700|800/i);
		}
		for (const path of ["/towns/atlantis", "/transporters/nobody", "/prices/coach", "/toString/coach"]) {
			expect((await get(`/v1/directory${path}`)).status, path).toBe(404);
		}
	});
});

describe("looking at prices (ADR 0046)", () => {
	const look = (query: string) => get<{ prices: object[] }>(`/v1/prices?origin_zone_id=NBO&${query}`);
	const rows = async () =>
		await env.itafika.prepare("SELECT (SELECT count(*) FROM quotes) AS quotes, (SELECT total(searches) FROM empty_searches) AS searches").first();

	it("gives the same options as a quote, but saves and counts nothing", async () => {
		const quoted = await quotes({ destination_town: "muranga", include_door_delivery: true });
		const before = await rows();
		const { body } = await look("destination_town=muranga&package_weight_kg=2&include_door_delivery=true");
		expect(body.prices).toEqual(quoted.map(({ quote_id: _, ...price }) => price));
		expect(JSON.stringify(body)).not.toContain("provider_id");
		expect((await look("destination_town=lamu&package_weight_kg=2")).body.prices).toEqual([]);
		expect(await rows()).toEqual(before);
	});

	it("needs a place, a town and a weight", async () => {
		expect((await look("destination_town=muranga")).status).toBe(400);
		expect((await look("package_weight_kg=2")).status).toBe(400);
		expect((await look("destination_town=muranga&package_weight_kg=2&include_door_delivery=yes")).status).toBe(400);
		expect((await look("destination_town=atlantis&package_weight_kg=2")).status).toBe(404);
	});
});

describe("searches that find nothing (ADR 0045)", () => {
	const searches = async () => (await get<{ searches: EmptySearch[] }>("/review/empty-searches", await reviewer())).body.searches;

	it("are counted by towns, and only when no transporter serves the route at that weight", async () => {
		await quotes({ destination_town: "lamu" });
		await quotes({ destination_town: "Lamu", package_weight_kg: 9 });
		await quotes({ destination_town: "muranga", package_weight_kg: 500 });
		await quotes({ destination_town: "muranga", package_type: "liquids" });
		await quotes({ destination_town: "muranga" });
		expect((await searches()).map(({ last_searched: _, ...search }) => search)).toEqual([
			{ from_town: "Nairobi", to_town: "Lamu", reason: "no_route", searches: 2 },
			{ from_town: "Nairobi", to_town: "Murang'a", reason: "too_heavy", searches: 1 },
		]);
	});
});

describe("reports of a wrong price (ADR 0045)", () => {
	const reports = async () => (await get<{ reports: PriceReport[] }>("/review/reports", await reviewer())).body.reports;
	const report = async (reason: string) => {
		const [quote] = await quotes({ destination_town: "muranga" });
		return (await post(`/v1/quotes/${quote!.quote_id}/reports`, { reason })).status;
	};

	it("join one open report for each price and reason", async () => {
		expect(await report("wrong_price")).toBe(204);
		expect(await report("wrong_price")).toBe(204);
		expect(await report("wrong_place")).toBe(204);
		expect(await reports()).toMatchObject([
			{ transporter: "Coach", from: { name: "City office", town: "Nairobi" }, to: { name: "Main office" }, reason: "wrong_price", cost_kes: 300, weight_kg: 2, reports: 2 },
			{ reason: "wrong_place", reports: 1 },
		]);
	});

	it("need a known quote and reason", async () => {
		expect(await report("it smells")).toBe(400);
		expect((await post(`/v1/quotes/qt_${"0".repeat(24)}/reports`, { reason: "wrong_price" })).status).toBe(404);
		expect((await post("/v1/quotes/nonsense/reports", { reason: "wrong_price" })).status).toBe(404);
	});

	it("stay apart for another weight's price, and keep the weight and price first reported", async () => {
		const at = async (package_weight_kg: number) => {
			const [quote] = await quotes({ destination_town: "muranga", package_weight_kg });
			return (await post(`/v1/quotes/${quote!.quote_id}/reports`, { reason: "not_offered" })).status;
		};
		expect([await at(2), await at(9), await at(4)]).toEqual([204, 204, 204]);
		const found = (await reports()).filter(({ reason }) => reason === "not_offered");
		expect(found.map(({ weight_kg, max_weight_kg, cost_kes, reports: count }) => [weight_kg, max_weight_kg, cost_kes, count])).toEqual([
			[2, 5, 300, 2],
			[9, 20, 450, 1],
		]);
		await env.itafika.prepare("DELETE FROM price_reports WHERE reason = 'not_offered'").run();
	});

	it("are closed by a reviewer, and a new report opens again", async () => {
		const [first] = await reports();
		const close = async () => (await post(`/review/reports/${first!.id}/close`, {}, await reviewer())).status;
		expect((await post(`/review/reports/${first!.id}/close`, {})).status).toBe(401);
		expect(await close()).toBe(204);
		expect(await close()).toBe(404);
		expect(await reports()).toHaveLength(1);
		await report("wrong_price");
		expect((await reports()).map(({ reports: count }) => count)).toEqual([1, 1]);
	});

	it("are deleted a year after they are closed, with old searches", async () => {
		const count = async (table: string) => (await env.itafika.prepare(`SELECT count(*) AS n FROM ${table}`).first<{ n: number }>())!.n;
		await runDailyMaintenance(env.itafika, new Date().toISOString());
		expect([await count("price_reports"), await count("empty_searches")]).toEqual([3, 2]);
		await runDailyMaintenance(env.itafika, new Date(Date.now() + 367 * 86_400_000).toISOString());
		expect([await count("price_reports"), await count("empty_searches")]).toEqual([2, 0]);
	});
});
