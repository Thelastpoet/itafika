import { SELF, env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";

const BASE = "https://api.itafika.dev";
const get = async (path: string) => {
  const res = await SELF.fetch(`${BASE}${path}`);
  return { status: res.status, body: (await res.json()) as any };
};

beforeAll(async () => {
  const zone = "INSERT INTO zones (id, name, type, town, county) VALUES (?,?,'stage',?,?)";
  const provider = "INSERT INTO providers (id, name, type) VALUES (?,?,'bus')";
  const rate =
    "INSERT INTO rates (provider_id, origin_zone_id, destination_zone_id, base_cost_kes, cost_per_kg_kes, est_time, source) VALUES (?,?,?,?,0,'1 day','https://source.example.com')";
  await env.itafika.batch([
    env.itafika.prepare(zone).bind("ATHI", "Athi Stage", "Athi River", "Machakos"),
    env.itafika.prepare(zone).bind("KSM", "Kisumu Stage", "Kisumu", "Kisumu"),
    env.itafika.prepare(zone).bind("NBI_QUIET", "A Quiet Office", "Nairobi", "Nairobi"),
    env.itafika.prepare(zone).bind("NBI", "Main Office", "Nairobi", "Nairobi"),
    env.itafika.prepare("INSERT OR IGNORE INTO modes (id, label, source) VALUES ('bus', 'Bus', 'test')"),
    env.itafika.prepare(provider).bind("alpha", "Alpha"),
    env.itafika.prepare(provider).bind("busy", "Busy Coach"),
    env.itafika.prepare(rate).bind("busy", "NBI", "KSM", 350),
    env.itafika.prepare(rate).bind("busy", "KSM", "NBI", 987),
    env.itafika.prepare(rate).bind("busy", "NBI", "ATHI", 654),
    env.itafika.prepare("UPDATE rates SET max_weight_kg = 7"),
    // A heavier band whose base is lower than the light price. It must not become the example.
    env.itafika.prepare(rate.replace(",0,", ",29,")).bind("busy", "NBI", "KSM", 0),
  ]);
});

describe("GET /v1/names", () => {
  it("puts the busiest towns, places and transporters first", async () => {
    const { status, body } = await get("/v1/names");
    expect(status).toBe(200);
    expect(body.zones.map(({ id }: { id: string }) => id)).toEqual(["NBI", "NBI_QUIET", "KSM", "ATHI"]);
    expect(body.providers.map(({ id }: { id: string }) => id)).toEqual(["busy", "alpha"]);
    expect(body.example).toMatchObject({ transporter: "Busy Coach", from: { town: "Nairobi" }, to: { town: "Kisumu" }, base_cost_kes: 350 });
  });

  it("gives away no price besides the example", async () => {
    const { example, ...names } = (await get("/v1/names")).body;
    expect(example.base_cost_kes).toBe(350);
    expect(Object.keys(names).sort()).toEqual(["modes", "providers", "zones"]);
    expect(JSON.stringify(names)).not.toMatch(/cost|source|987|654/);
  });
});

describe("GET /v1/listed-price", () => {
  const path = (provider: string, origin: string, destination: string) =>
    `/v1/listed-price?provider_id=${provider}&origin_zone_id=${origin}&destination_zone_id=${destination}`;

  it("answers for one route, in one direction", async () => {
    expect((await get(path("busy", "NBI", "KSM"))).body.prices).toEqual([
      { base_cost_kes: 350, cost_per_kg_kes: 0, max_weight_kg: 7, collection_type: "office_pickup" },
      { base_cost_kes: 0, cost_per_kg_kes: 29, max_weight_kg: null, collection_type: "office_pickup" },
    ]);
    expect((await get(path("busy", "ATHI", "NBI"))).body.prices).toEqual([]);
  });

  it("needs the whole route, so it cannot list prices", async () => {
    expect((await get("/v1/listed-price?provider_id=busy")).status).toBe(400);
  });

  it("slows down an address that asks for too many", async () => {
    const statuses = new Set<number>();
    for (let i = 0; i < 130; i += 1) {
      const res = await SELF.fetch(`${BASE}${path("a", "b", "c")}`, { headers: { "cf-connecting-ip": "203.0.113.9" } });
      statuses.add(res.status);
      await res.body?.cancel();
    }
    expect([...statuses]).toEqual([200, 429]);
  });
});
