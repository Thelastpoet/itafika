import { SELF, env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";

const zone = (id: string, name: string, town: string) =>
	env.itafika.prepare("INSERT INTO zones (id, name, type, town, county) VALUES (?,?,'stage',?,?)").bind(id, name, town, town);
const rate = (provider: string, from: string, to: string, cost: number, maxKg: number) =>
	env.itafika
		.prepare("INSERT INTO rates (provider_id, origin_zone_id, destination_zone_id, base_cost_kes, cost_per_kg_kes, est_time, max_weight_kg, source) VALUES (?,?,?,?,0,'next day',?,'test')")
		.bind(provider, from, to, cost, maxKg);

beforeAll(async () => {
	await env.itafika.batch([
		zone("KSM_STAGE", "Kisumu Stage", "Kisumu"),
		zone("KSM_POST", "Kisumu Post Office", "Kisumu"),
		zone("KSM_MALL", "Kisumu Mall", "Kisumu"),
		zone("MSA_STAGE", "Mombasa Stage", "Mombasa"),
		zone("NKR_STAGE", "Nakuru Stage", "Nakuru"),
		env.itafika.prepare("INSERT INTO modes (id, label, source) VALUES ('bus', 'Bus', 'test')"),
		env.itafika.prepare("INSERT INTO providers (id, name, type) VALUES ('blue', 'Blue Bus', 'bus'), ('red', 'Red Bus', 'bus')"),
		rate("blue", "KSM_STAGE", "MSA_STAGE", 250, 7),
		rate("red", "KSM_STAGE", "MSA_STAGE", 300, 7),
		rate("red", "KSM_POST", "MSA_STAGE", 400, 3),
		rate("blue", "KSM_STAGE", "KSM_MALL", 100, 7),
	]);
});

async function quote(from: string, to: string, kg = 1) {
	const res = await SELF.fetch("https://api.itafika.dev/v1/quotes", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ origin_zone_id: from, destination_zone_id: to, package_weight_kg: kg }),
	});
	expect(res.status).toBe(200);
	const { quotes } = (await res.json()) as { quotes: { quote_id: string; provider_name: string; estimated_cost_kes: number; drop_off_point?: unknown }[] };
	return quotes;
}
const prices = async (...args: Parameters<typeof quote>) =>
	(await quote(...args)).map((q) => [q.provider_name, q.estimated_cost_kes]);

describe("prices from anywhere in the shop's town", () => {
	it("finds a price that starts at another place in the town", async () => {
		expect(await prices("KSM_MALL", "MSA_STAGE")).toEqual([["Blue Bus", 250], ["Red Bus", 300]]);
	});

	it("uses the transporter's own price from the exact place, even if another place is cheaper", async () => {
		expect(await prices("KSM_POST", "MSA_STAGE")).toEqual([["Blue Bus", 250], ["Red Bus", 400]]);
	});

	it("keeps that place's weight limit", async () => {
		expect(await prices("KSM_POST", "MSA_STAGE", 5)).toEqual([["Blue Bus", 250]]);
	});

	it("says where the shop takes the parcel", async () => {
		const [blue, red] = await quote("KSM_POST", "MSA_STAGE");
		expect(blue!.drop_off_point).toEqual({ zone_id: "KSM_STAGE", name: "Kisumu Stage", town: "Kisumu" });
		expect(red!.drop_off_point).toEqual({ zone_id: "KSM_POST", name: "Kisumu Post Office", town: "Kisumu" });
	});

	it("doesn't use prices from another town", async () => {
		expect(await prices("NKR_STAGE", "MSA_STAGE")).toEqual([]);
	});

	it("doesn't price a parcel to the place it starts from", async () => {
		expect(await prices("KSM_MALL", "KSM_MALL")).toEqual([]);
		expect(await prices("KSM_POST", "KSM_MALL")).toEqual([["Blue Bus", 100]]);
	});

	it("lists the same transporters in options", async () => {
		const res = await SELF.fetch("https://api.itafika.dev/v1/options?origin_zone_id=KSM_POST&destination_town=Mombasa");
		const { options } = (await res.json()) as { options: { provider_name: string; from_cost_kes: number }[] };
		expect(options.map((o) => [o.provider_name, o.from_cost_kes])).toEqual([["Blue Bus", 250], ["Red Bus", 400]]);
	});

	it("books a price found this way and keeps the place the shop asked about", async () => {
		const [first] = await quote("KSM_MALL", "MSA_STAGE");
		const res = await SELF.fetch("https://api.itafika.dev/v1/deliveries", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ quote_id: first!.quote_id, shop_order_ref: "ORDER-1" }),
		});
		expect(res.status).toBe(201);
		const { quote: booked } = (await res.json()) as { quote: { drop_off_point?: { zone_id: string } } };
		expect(booked.drop_off_point?.zone_id).toBe("KSM_STAGE");
		const saved = await env.itafika.prepare("SELECT origin_zone_id FROM quotes WHERE quote_id = ?").bind(first!.quote_id).first();
		expect(saved).toEqual({ origin_zone_id: "KSM_MALL" });
	});
});
