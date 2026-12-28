import { SELF, env } from "cloudflare:test";
import type { Quote } from "@itafika/core";
import { beforeAll, describe, expect, it } from "vitest";

import { bookDelivery } from "../src/delivery-service.js";
import { approveSubmission, getSubmissionDetails, createSubmission } from "../src/moderation.js";
import { listOptions } from "../src/options-service.js";
import type { AdapterRegistry } from "../src/providers.js";
import { createQuotes } from "../src/quote-service.js";

const NOW = "2026-12-22T10:00:00.000Z";
const zone = (id: string, name: string, town: string) =>
	env.itafika.prepare("INSERT INTO zones (id, name, type, town, county) VALUES (?,?,'stage',?,?)").bind(id, name, town, town);
const rate = (provider: string, from: string, to: string, cost: number, collection = "office_pickup", dropOff = "office_drop_off", maxKg = 10) =>
	env.itafika
		.prepare(
			"INSERT INTO rates (provider_id, origin_zone_id, destination_zone_id, base_cost_kes, cost_per_kg_kes, est_time, max_weight_kg, collection_type, drop_off_type, source) VALUES (?,?,?,?,0,'today',?,?,?,'test')",
		)
		.bind(provider, from, to, cost, maxKg, collection, dropOff);

beforeAll(async () => {
	await env.itafika.batch([
		zone("NBO_CBD", "CBD", "Nairobi"),
		zone("NBO_KAREN", "Karen", "Nairobi"),
		zone("NBO_KILIMANI", "Kilimani", "Nairobi"),
		// A shop's own ids, not in the format the website uses.
		zone("muranga-stage", "Murang'a Stage", "Murang'a"),
		zone("muranga-post", "Murang'a Post Office", "Murang'a"),
		zone("muranga-post-2", "Another Post Office", "Murang'a"),
		zone("muranga-far", "Far Post Office", "Murang'a"),
		zone("muranga-courier", "Courier office", "Murang'a"),
		zone("muranga-estate", "Estate", "Murang'a"),
		env.itafika.prepare("INSERT INTO modes (id, label, source) VALUES ('bus', 'Bus', 'test'), ('boda', 'Boda', 'test')"),
		env.itafika.prepare(
			"INSERT INTO providers (id, name, type, not_accepted) VALUES ('sacco','Sacco','bus',NULL), ('post','Post','bus',NULL), ('courier','Courier','bus','electronics;liquids'), ('boda','Boda','boda',NULL)",
		),
		rate("sacco", "NBO_CBD", "muranga-stage", 300),
		rate("post", "NBO_CBD", "muranga-post", 350),
		rate("post", "NBO_CBD", "muranga-post-2", 350),
		rate("post", "NBO_CBD", "muranga-far", 420),
		rate("courier", "NBO_CBD", "muranga-courier", 400),
		rate("courier", "NBO_CBD", "muranga-estate", 600, "door_delivery"),
		rate("boda", "NBO_CBD", "NBO_KILIMANI", 150, "door_delivery", "shop_pickup"),
	]);
});

const api = (path: string, body?: unknown) =>
	SELF.fetch(`https://api.itafika.dev/v1${path}`, body === undefined ? undefined : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

async function quotes(to: Record<string, unknown>, origin_zone_id = "NBO_CBD"): Promise<Quote[]> {
	const res = await api("/quotes", { origin_zone_id, package_weight_kg: 2, ...to });
	expect(res.status).toBe(200);
	return ((await res.json()) as { quotes: Quote[] }).quotes;
}
const summary = (list: Quote[]) => list.map((q) => [q.provider_name, q.estimated_cost_kes, q.collection_points?.map((p) => p.zone_id)]);

const EVERYONE = [
	["Sacco", 300, ["muranga-stage"]],
	["Post", 350, ["muranga-post-2", "muranga-post"]],
	["Courier", 400, ["muranga-courier"]],
	["Post", 420, ["muranga-far"]],
];

describe("every option for a town in one call", () => {
	it("returns everyone who serves the town, with places that cost the same together", async () => {
		expect(summary(await quotes({ destination_town: "Murang'a" }))).toEqual(EVERYONE);
	});

	it.each(["muranga", "MURANG’A", " Murang a "])("accepts the town written as %j", async (destination_town) => {
		expect(await quotes({ destination_town })).toHaveLength(EVERYONE.length);
	});

	it("returns the same from any place in the town, but only the place asked for when a transporter serves it", async () => {
		expect(summary(await quotes({ destination_zone_id: "muranga-stage" }))).toEqual(EVERYONE);
		expect(summary(await quotes({ destination_zone_id: "muranga-post" }))).toEqual([
			["Sacco", 300, ["muranga-stage"]],
			["Post", 350, ["muranga-post"]],
			["Courier", 400, ["muranga-courier"]],
		]);
	});

	it("offers door delivery only to the exact place", async () => {
		const doors = (list: Quote[]) => list.filter((q) => q.collection_type === "door_delivery").map((q) => q.estimated_cost_kes);
		expect(doors(await quotes({ destination_zone_id: "muranga-estate" }))).toEqual([600]);
		expect(doors(await quotes({ destination_zone_id: "muranga-stage" }))).toEqual([]);
		expect(doors(await quotes({ destination_town: "Murang'a" }))).toEqual([]);
	});

	it("says which place and town were understood", async () => {
		const read = async (to: object) => (await (await api("/quotes", { origin_zone_id: "NBO_CBD", package_weight_kg: 2, ...to })).json()) as Record<string, unknown>;
		expect(await read({ destination_town: "muranga" })).toMatchObject({ destination_town: "Murang'a" });
		expect(await read({ destination_town: "muranga" })).not.toHaveProperty("destination_zone_id");
		expect(await read({ destination_zone_id: "muranga-post" })).toMatchObject({ destination_zone_id: "muranga-post", destination_town: "Murang'a" });
	});

	it("needs one destination, not none or two", async () => {
		const status = async (to: object) => (await api("/quotes", { origin_zone_id: "NBO_CBD", package_weight_kg: 2, ...to })).status;
		expect(await status({})).toBe(400);
		expect(await status({ destination_zone_id: "muranga-post", destination_town: "Murang'a" })).toBe(400);
		expect(await status({ destination_town: 5 })).toBe(400);
		expect(await status({ destination_town: "Atlantis" })).toBe(404);
		expect(await status({ destination_town: "-" })).toBe(404);
	});

	it("finds the town in options too, however it is written", async () => {
		const res = await api("/options?origin_zone_id=NBO_CBD&destination_town=muranga");
		const body = (await res.json()) as { destination_town: string; options: unknown[] };
		expect(body.destination_town).toBe("Murang'a");
		expect(body.options).toHaveLength(4);
	});
});

describe("where a price comes from", () => {
	it("is on each quote, with the weight limit, and is as old as the oldest price behind it", async () => {
		await env.itafika.batch([
			env.itafika.prepare("UPDATE rates SET source = 'https://post.example/rates (read 2026-12-22)', checked_on = '2026-12-22' WHERE destination_zone_id = 'muranga-post'"),
			env.itafika.prepare("UPDATE rates SET source = 'I called them, October 2026', checked_on = '2026-10-05', max_weight_kg = 5 WHERE destination_zone_id = 'muranga-post-2'"),
		]);
		const post = (list: Quote[]) => list.find((q) => q.provider_name === "Post");
		expect(post(await quotes({ destination_zone_id: "muranga-post" }))).toMatchObject({
			max_weight_kg: 10,
			price_source: { text: "https://post.example/rates (read 2026-12-22)", url: "https://post.example/rates", checked_on: "2026-12-22" },
		});
		expect(post(await quotes({ destination_town: "Murang'a" }))).toMatchObject({
			max_weight_kg: 5,
			price_source: { text: "I called them, October 2026", checked_on: "2026-10-05" },
		});
	});

	it("is dated the day a reviewer approves it", async () => {
		const payload = { provider_id: "sacco", origin_zone_id: "NBO_CBD", destination_zone_id: "muranga-stage", base_cost_kes: 300, cost_per_kg_kes: 0, est_time: "today", max_weight_kg: 10, collection_type: "office_pickup", source: "I work there" };
		const submission = await createSubmission(env.itafika, { target: "rates", operation: "update", payload, source: "I work there", submitted_by: "Asha" }, NOW);
		expect(await approveSubmission(env.itafika, submission!.id, "reviewer", null, NOW, (await getSubmissionDetails(env.itafika, submission!.id))?.current_row)).toMatchObject({ ok: true });
		const [sacco] = await quotes({ destination_town: "Murang'a" });
		expect(sacco!.price_source).toEqual({ text: "I work there", checked_on: "2026-12-22" });
	});
});

describe("booking one of several places", () => {
	const book = async (collection_zone_id?: string) => {
		const post = (await quotes({ destination_town: "Murang'a" })).find((q) => q.collection_points?.length === 2)!;
		const res = await api("/deliveries", { quote_id: post.quote_id, shop_order_ref: "ORDER-1", collection_zone_id });
		return { status: res.status, body: (await res.json()) as { quote: Quote } };
	};

	it("keeps the place the customer chose", async () => {
		const { status, body } = await book("muranga-post");
		expect(status).toBe(201);
		expect(body.quote.collection_point).toEqual({ zone_id: "muranga-post", name: "Murang'a Post Office", town: "Murang'a" });
		const saved = await env.itafika.prepare("SELECT collection_point_zone_id AS id FROM quotes WHERE quote_id = ?").bind(body.quote.quote_id).first();
		expect(saved).toEqual({ id: "muranga-post" });
		expect(body.quote.drop_off_point).toMatchObject({ zone_id: "NBO_CBD" });
		expect(body.quote.price_source).toBeDefined();
		expect(body.quote).not.toHaveProperty("collection_points"); // the choice is made
	});

	it("uses the quote's own place when none is sent, and refuses one it doesn't offer", async () => {
		expect((await book()).body.quote.collection_point?.zone_id).toBe("muranga-post-2");
		expect((await book("muranga-stage")).status).toBe(400);
	});
});

describe("a rider who fetches the parcel", () => {
	it("is priced only from the exact place, with nowhere to take the parcel", async () => {
		const [boda] = await quotes({ destination_zone_id: "NBO_KILIMANI" });
		expect(boda).toMatchObject({ provider_name: "Boda", estimated_cost_kes: 150, drop_off_type: "shop_pickup" });
		expect(boda).not.toHaveProperty("drop_off_point");
		expect(await quotes({ destination_zone_id: "NBO_KILIMANI" }, "NBO_KAREN")).toEqual([]);
	});

	it("doesn't change prices from an office, which count for the whole town", async () => {
		expect(summary(await quotes({ destination_town: "Murang'a" }, "NBO_KAREN"))).toEqual(EVERYONE);
	});
});

describe("what a transporter refuses to carry", () => {
	const names = async (package_type?: string) => (await quotes({ destination_town: "Murang'a", package_type })).map((q) => q.provider_name);

	it("leaves the transporter out for that kind of parcel only", async () => {
		expect(await names("Electronics")).toEqual(["Sacco", "Post", "Post"]);
		expect(await names("apparel")).toContain("Courier");
	});

	it("is shown on the quote when the shop doesn't say what is in the parcel", async () => {
		const courier = (await quotes({ destination_town: "Murang'a" })).find((q) => q.provider_name === "Courier");
		expect(courier?.not_accepted).toEqual(["electronics", "liquids"]);
	});

	it("survives a correction that doesn't mention it", async () => {
		const submission = await createSubmission(
			env.itafika,
			{ target: "providers", operation: "update", payload: { id: "courier", name: "Courier", type: "bus" }, source: "test", submitted_by: "test" },
			NOW,
		);
		expect(await approveSubmission(env.itafika, submission!.id, "reviewer", null, NOW, (await getSubmissionDetails(env.itafika, submission!.id))?.current_row)).toMatchObject({ ok: true });
		expect(await names("electronics")).not.toContain("Courier");
	});
});

describe("a transporter with its own system", () => {
	const live = (book: () => Promise<{ provider_ref: string; status: "booking_requested" }>): AdapterRegistry => ({
		sacco: ({ provider }) => ({
			info: provider,
			quote: async ({ destination_town }) => ({
				estimated_cost_kes: 275,
				estimated_time: "2 hours",
				collection_type: "office_pickup",
				collection_point: { zone_id: "muranga-stage", name: `Desk in ${destination_town}` },
			}),
			coverage: async () => [{ collection_type: "office_pickup", collection_points: [{ zone_id: "muranga-stage", name: "Desk" }], from_cost_kes: 275 }],
			book,
		}),
	});
	const request = { origin_zone_id: "NBO_CBD", destination_town: "muranga", package_weight_kg: 2 };

	async function liveQuote(registry: AdapterRegistry): Promise<Quote> {
		const result = await createQuotes(env, request, registry);
		if (!result.ok) throw new Error(result.code);
		expect(result.body.quotes.map((q) => q.provider_name)).toEqual(["Sacco", "Post", "Courier", "Post"]);
		return result.body.quotes[0]!;
	}

	it("answers prices, options and bookings itself, beside the listed prices", async () => {
		const registry = live(async () => ({ provider_ref: "SACCO-77", status: "booking_requested" }));
		const quote = await liveQuote(registry);
		expect(quote).toMatchObject({ estimated_cost_kes: 275, collection_point: { name: "Desk in Murang'a" } });

		const { options } = await listOptions(env, "NBO_CBD", "muranga", undefined, registry);
		expect(options[0]).toMatchObject({ provider_name: "Sacco", from_cost_kes: 275 });

		const booked = await bookDelivery(env, { quote_id: quote.quote_id, shop_order_ref: "ORDER-1" }, registry);
		expect(booked.ok).toBe(true);
		const saved = await env.itafika.prepare("SELECT provider_ref FROM deliveries WHERE quote_id = ?").bind(quote.quote_id).first();
		expect(saved).toEqual({ provider_ref: "SACCO-77" });
	});

	it("can be booked again after its system fails", async () => {
		const quote = await liveQuote(live(async () => Promise.reject(new Error("down"))));
		const order = { quote_id: quote.quote_id, shop_order_ref: "ORDER-1" };
		expect(await bookDelivery(env, order, live(async () => Promise.reject(new Error("down"))))).toEqual({ ok: false, reason: "provider_unavailable" });
		expect((await bookDelivery(env, order, live(async () => ({ provider_ref: "OK", status: "booking_requested" })))).ok).toBe(true);
	});
});

describe("finding places", () => {
	const ids = async (path: string) => ((await (await api(path)).json()) as { zones: { id: string }[] }).zones.map(({ id }) => id);

	it("ignores capitals, spaces, hyphens and apostrophes", async () => {
		expect(await ids("/zones/search?q=muranga%20stage")).toEqual(["muranga-stage"]);
		expect(await ids("/zones?town=muranga")).toHaveLength(6);
		expect(await ids("/zones/search?q=-")).toEqual([]);
	});

	it("can be read to the end in parts", async () => {
		const all = await ids("/zones");
		expect([...(await ids("/zones?limit=5")), ...(await ids("/zones?limit=5&offset=5"))]).toEqual(all);
		expect(await ids("/zones?limit=5&offset=nonsense")).toEqual(all.slice(0, 5));
	});
});
