import type { Submission } from "@itafika/core";
import { describe, expect, it } from "vitest";

import { searchRates, sentRows, summarize } from "./summary.js";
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
  collection_type: "office_pickup" as const,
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

  it("keeps office and door prices apart", () => {
    const door = { collection_type: "door_delivery" as const };
    const rates = [...reference.rates, rate("posta", 600, door)];
    expect(summarize(suggest("rates", "create", rate("mololine", 700, door)), { ...reference, rates }, [])).toMatchObject({
      others: ["Posta KES 320 (up to 20 kg)", "Mololine to Main Stage, Nakuru KES 400 (up to 20 kg)", "Posta KES 600 (up to 20 kg, to the door)"],
      problem: null,
    });
  });

  it("names the details of a place and what a transporter takes", () => {
    const place = { ...zone("NKR", "Main Stage", "Nakuru"), phone: "0722000000" };
    expect(summarize(suggest("zones", "update", place), reference, []).changes).toEqual(["Phone: blank → 0722000000"]);
    const posta = { id: "posta", name: "Posta", type: "national_courier", accepted: "documents;fragile" };
    expect(summarize(suggest("providers", "update", posta), reference, []).changes).toEqual(["Takes: blank → documents, fragile"]);
    const careful = { id: "posta", name: "Posta", type: "national_courier", accepted_with_conditions: "fragile:Pack it well;live_animals:Call first" };
    expect(summarize(suggest("providers", "update", careful), reference, []).changes).toEqual([
      "Takes with conditions: blank → fragile: Pack it well. live_animals: Call first",
    ]);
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

it("sentRows shows what someone sent, with a cleared detail as removed", () => {
  expect(sentRows({ phone: "0722000000", hours: null, accepted: "documents;electronics" }, "I work there")).toEqual([
    ["Phone", "0722000000", false],
    ["Opening hours", "Removed", true],
    ["Takes", "documents, electronics", true],
    ["How you know", "I work there", true],
  ]);
});
