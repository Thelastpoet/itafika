import type { Submission } from "@itafika/core";
import { describe, expect, it } from "vitest";

import { searchRates, summarize } from "./summary.js";
import type { ReferenceData } from "./types.js";

const zone = (id: string, name: string, town: string) => ({ id, name, town, county: town, type: "stage" });
const rate = (provider_id: string, base_cost_kes: number, more = {}) => ({
  provider_id,
  origin_zone_id: "NBI",
  destination_zone_id: "NKR",
  base_cost_kes,
  cost_per_kg_kes: 0,
  est_time: "3 hours",
  max_weight_kg: 20,
  source: "x",
  ...more,
});
const reference: ReferenceData = {
  zones: [zone("NBI", "RNG Plaza", "Nairobi"), zone("NKR", "Main Stage", "Nakuru")],
  providers: [
    { id: "mololine", name: "Mololine", type: "matatu_sacco" },
    { id: "posta", name: "Posta", type: "national_courier" },
  ],
  modes: [],
  rates: [rate("mololine", 400), rate("posta", 320)],
};
const suggest = (target: string, operation: string, payload: object) => ({ target, operation, payload }) as unknown as Submission;

describe("summarize", () => {
  it("shows what a price correction changes and what others charge", () => {
    expect(summarize(suggest("rates", "update", rate("mololine", 450)), reference, [])).toMatchObject({
      title: "Nairobi to Nakuru",
      price: "KES 450",
      changes: ["Price: KES 400 → KES 450"],
      others: ["Posta KES 320 (up to 20 kg)"],
      problem: null,
    });
  });

  it("says when a price uses a place we don't list", () => {
    const summary = summarize(suggest("rates", "create", rate("posta", 300, { destination_zone_id: "GONE" })), reference, []);
    expect(summary.problem).toContain("GONE");
  });

  it("asks for the new place first when it was sent along with the price", () => {
    const place = suggest("zones", "create", zone("NEW", "Town Stage", "Embu"));
    const summary = summarize(suggest("rates", "create", rate("posta", 300, { destination_zone_id: "NEW" })), reference, [place]);
    expect(summary).toMatchObject({ title: "Nairobi to Embu", problem: "Approve Town Stage first." });
  });

  it("blocks a new price for a route that is already listed", () => {
    expect(summarize(suggest("rates", "create", rate("posta", 300)), reference, []).problem).toContain("KES 320");
  });

  it("compares with the price each transporter has for that weight", () => {
    const rates = [rate("posta", 300, { max_weight_kg: 5 }), rate("posta", 450, { max_weight_kg: 10 }), rate("posta", 150, { cost_per_kg_kes: 30, max_weight_kg: null })];
    const summary = summarize(suggest("rates", "create", rate("mololine", 400, { max_weight_kg: 8 })), { ...reference, rates }, []);
    expect(summary).toMatchObject({ others: ["Posta KES 450 (up to 10 kg)"], problem: null });
  });

  it("does not print undefined once the details are removed", () => {
    expect(summarize(suggest("rates", "create", { redacted: true }), reference, []).title).toBe("Details removed");
  });
});

describe("searchRates", () => {
  it("finds a price by town, office and transporter together, and nothing before a search", () => {
    const found = (query: string) => searchRates(reference, query).map(({ rate }) => rate.provider_id);
    expect(found("nairobi nakuru")).toEqual(["mololine", "posta"]);
    expect(found("plaza POSTA")).toEqual(["posta"]);
    expect(found("kisumu")).toEqual([]);
    expect(found("  ")).toEqual([]);
  });
});
