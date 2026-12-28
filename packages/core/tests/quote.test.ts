import { describe, expect, it } from "vitest";
import { estimateCostKes, priceSource, rateAppliesToWeight } from "../src/quote.js";

describe("estimateCostKes", () => {
  it("is the base cost for a flat-rate provider", () => {
    expect(estimateCostKes({ base_cost_kes: 300, cost_per_kg_kes: 0 }, 2.5)).toBe(300);
  });

  it("adds cost-per-kg using the ceiling of the weight", () => {
    // 500 + ceil(2.5)=3 * 20 = 560
    expect(estimateCostKes({ base_cost_kes: 500, cost_per_kg_kes: 20 }, 2.5)).toBe(560);
  });

  it("rounds to the nearest 10 KES", () => {
    expect(estimateCostKes({ base_cost_kes: 404, cost_per_kg_kes: 0 }, 1)).toBe(400);
    expect(estimateCostKes({ base_cost_kes: 405, cost_per_kg_kes: 0 }, 1)).toBe(410);
  });
});

describe("rateAppliesToWeight", () => {
  it("accepts any weight when no cap is set", () => {
    expect(rateAppliesToWeight({ max_weight_kg: undefined }, 999)).toBe(true);
  });

  it("accepts weights at or below the cap and rejects above", () => {
    expect(rateAppliesToWeight({ max_weight_kg: 20 }, 20)).toBe(true);
    expect(rateAppliesToWeight({ max_weight_kg: 20 }, 20.1)).toBe(false);
  });
});

describe("priceSource", () => {
  it("finds the web address in the source and keeps the date", () => {
    const source = "https://example.com/rates.pdf (0-5 kg; limit from https://example.com/other/; read 2026-12-22)";
    expect(priceSource({ source, checked_on: "2026-12-22" })).toEqual({ text: source, url: "https://example.com/rates.pdf", checked_on: "2026-12-22" });
    expect(priceSource({ source: "It's on their website: https://example.com/a." }).url).toBe("https://example.com/a");
  });

  it("keeps an address that doesn't work as plain text", () => {
    expect(priceSource({ source: "https://[posta rates" })).toEqual({ text: "https://[posta rates" });
    expect(priceSource({ source: "http://%zz/rates" })).toEqual({ text: "http://%zz/rates" });
  });

  it("says nothing about a page or a date it doesn't know", () => {
    expect(priceSource({ source: "I called them, December 2026" })).toEqual({ text: "I called them, December 2026" });
  });
});
