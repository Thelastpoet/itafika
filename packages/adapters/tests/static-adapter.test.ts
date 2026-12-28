import { describe, expect, it } from "vitest";
import { StaticRateAdapter } from "../src/index.js";

const provider = {
  id: "mololine",
  name: "Mololine Sacco",
  type: "matatu_sacco" as const,
  reliability_score: 0.98,
};

const rates = [
  {
    provider_id: "mololine",
    origin_zone_id: "ZONE_NBI_CBD_01",
    destination_zone_id: "ZONE_NKR_MAIN",
    base_cost_kes: 600,
    cost_per_kg_kes: 0,
    est_time: "2 hours",
    max_weight_kg: 20,
    collection_type: "office_pickup" as const,
    source: "test",
  },
  {
    provider_id: "mololine",
    origin_zone_id: "ZONE_NBI_CBD_01",
    destination_zone_id: "ZONE_NKR_MAIN",
    base_cost_kes: 400,
    cost_per_kg_kes: 0,
    est_time: "3 hours",
    max_weight_kg: 20,
    collection_type: "office_pickup" as const,
    source: "test",
  },
  {
    provider_id: "mololine",
    origin_zone_id: "ZONE_NBI_CBD_01",
    destination_zone_id: "ZONE_ELD_MAIN",
    base_cost_kes: 500,
    cost_per_kg_kes: 20,
    est_time: "5 hours",
    max_weight_kg: 20,
    collection_type: "door_delivery" as const,
    source: "test",
  },
];

const zones = [
  { id: "ZONE_NKR_MAIN", name: "Nakuru Main Stage", type: "stage" as const, town: "Nakuru" },
  { id: "ZONE_ELD_MAIN", name: "Eldoret Main Stage", type: "stage" as const, town: "Eldoret" },
];

describe("StaticRateAdapter", () => {
  const adapter = new StaticRateAdapter({ provider, rates, zones });

  it("returns a quote for a served route", async () => {
    await expect(
      adapter.quote({
        origin_zone_id: "ZONE_NBI_CBD_01",
        destination_zone_id: "ZONE_ELD_MAIN",
        package_weight_kg: 2.5,
      }),
    ).resolves.toEqual([
      {
        estimated_cost_kes: 560,
        delivery_point: { zone_id: "ZONE_ELD_MAIN", name: "Eldoret Main Stage", town: "Eldoret" },
        estimated_time: "5 hours",
        reliability_score: 0.98,
        collection_type: "door_delivery",
        drop_off_type: "office_drop_off",
        max_weight_kg: 20,
        price_source: { text: "test" },
      },
    ]);
  });

  it("chooses the cheapest applicable rate for the provider", async () => {
    await expect(
      adapter.quote({
        origin_zone_id: "ZONE_NBI_CBD_01",
        destination_zone_id: "ZONE_NKR_MAIN",
        package_weight_kg: 2,
      }),
    ).resolves.toEqual([
      {
        estimated_cost_kes: 400,
        estimated_time: "3 hours",
        reliability_score: 0.98,
        collection_type: "office_pickup",
        collection_point: { zone_id: "ZONE_NKR_MAIN", name: "Nakuru Main Stage", town: "Nakuru" },
        collection_points: [{ zone_id: "ZONE_NKR_MAIN", name: "Nakuru Main Stage", town: "Nakuru" }],
        drop_off_type: "office_drop_off",
        max_weight_kg: 20,
        price_source: { text: "test" },
      },
    ]);
  });

  it("returns null for an unserved route", async () => {
    await expect(
      adapter.quote({
        origin_zone_id: "ZONE_NBI_CBD_01",
        destination_zone_id: "ZONE_NOWHERE",
        package_weight_kg: 2,
      }),
    ).resolves.toBeNull();
  });

  it("returns null when the weight cap is exceeded", async () => {
    await expect(
      adapter.quote({
        origin_zone_id: "ZONE_NBI_CBD_01",
        destination_zone_id: "ZONE_NKR_MAIN",
        package_weight_kg: 25,
      }),
    ).resolves.toBeNull();
  });

  it("uses the band the weight falls in, even when a heavier band would come out cheaper", async () => {
    const band = (max_weight_kg: number | undefined, base_cost_kes: number, cost_per_kg_kes = 0) => ({
      ...rates[0]!,
      base_cost_kes,
      cost_per_kg_kes,
      max_weight_kg,
    });
    const banded = new StaticRateAdapter({ provider, zones, rates: [band(undefined, 0, 29), band(7, 350), band(25, 650), band(10, 400)] });
    const price = async (package_weight_kg: number) =>
      (await banded.quote({ origin_zone_id: "ZONE_NBI_CBD_01", destination_zone_id: "ZONE_NKR_MAIN", package_weight_kg }))?.[0]?.estimated_cost_kes;
    expect(await Promise.all([1, 7, 7.5, 10, 10.1, 25, 26, 40].map(price))).toEqual([350, 350, 400, 400, 650, 650, 750, 1160]);

    const [nakuru] = await banded.coverage({ origin_zone_id: "ZONE_NBI_CBD_01", destination_town: "Nakuru" });
    expect(nakuru?.from_cost_kes).toBe(350);
  });

  it("creates a provider-side booking reference", async () => {
    const result = await adapter.book({
      quote_id: "qt_b1a56ce02d7345f398ee2c04",
      origin_zone_id: "ZONE_NBI_CBD_01",
      destination_zone_id: "ZONE_NKR_MAIN",
      shop_order_ref: "ORDER-12345",
      shop_handoff_url: "https://shop.example.com/delivery-handoff/ORDER-12345",
    });

    expect(result.status).toBe("booking_requested");
    expect(result.provider_ref).toMatch(/^mololine_[a-f0-9]{32}$/);
  });

  it("reports coverage into a town with named collection points and a from-cost", async () => {
    // Nakuru has two office_pickup rates (cheapest 400).
    await expect(
      adapter.coverage({ origin_zone_id: "ZONE_NBI_CBD_01", destination_town: "Nakuru" }),
    ).resolves.toEqual([
      {
        collection_type: "office_pickup",
        collection_points: [{ zone_id: "ZONE_NKR_MAIN", name: "Nakuru Main Stage", town: "Nakuru" }],
        from_cost_kes: 400,
      },
    ]);
  });

  it("returns no coverage for a town it does not serve", async () => {
    await expect(
      adapter.coverage({ origin_zone_id: "ZONE_NBI_CBD_01", destination_town: "Atlantis" }),
    ).resolves.toEqual([]);
  });

  it("omits reliability_score when the provider asserts none (ADR 0021)", async () => {
    const { reliability_score: _ignored, ...unscored } = provider;
    const unscoredAdapter = new StaticRateAdapter({ provider: unscored, rates, zones });

    await expect(
      unscoredAdapter.quote({
        origin_zone_id: "ZONE_NBI_CBD_01",
        destination_zone_id: "ZONE_ELD_MAIN",
        package_weight_kg: 2.5,
      }),
    ).resolves.toEqual([
      {
        estimated_cost_kes: 560,
        delivery_point: { zone_id: "ZONE_ELD_MAIN", name: "Eldoret Main Stage", town: "Eldoret" },
        estimated_time: "5 hours",
        collection_type: "door_delivery",
        drop_off_type: "office_drop_off",
        max_weight_kg: 20,
        price_source: { text: "test" },
      },
    ]);
  });
});
