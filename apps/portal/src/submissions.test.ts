import { describe, expect, it } from "vitest";

import { describeSubmission, safeLink } from "./format.js";
import { countyOf, findProvider, findZone, rateDraft, zonesByUse } from "./submissions.js";

const values = {
  provider_id: "mololine",
  origin_zone_id: "ZONE_NBI_CBD_01",
  destination_zone_id: "ZONE_NKR_MAIN",
  base_cost_kes: "450",
  cost_per_kg_kes: "0",
  est_time: " 3 hours ",
  max_weight_kg: "",
  collection_type: "office_pickup",
  source: " desk call ",
};
const listed = {
  provider_id: "mololine",
  origin_zone_id: "ZONE_NBI_CBD_01",
  destination_zone_id: "ZONE_NKR_MAIN",
  base_cost_kes: 400,
  cost_per_kg_kes: 0,
  est_time: "3 hours",
  max_weight_kg: 20,
  source: "seed-illustrative",
};

describe("rateDraft", () => {
  it("sends a price for a listed route as an update, so it can be approved", () => {
    expect(rateDraft(values, [listed]).operation).toBe("update");
  });

  it("sends a new route as a create, including the opposite direction", () => {
    const reverse = { ...listed, origin_zone_id: listed.destination_zone_id, destination_zone_id: listed.origin_zone_id };
    expect(rateDraft(values, [reverse]).operation).toBe("create");
  });

  it("trims text and turns a blank weight limit into null", () => {
    expect(rateDraft(values, []).payload).toMatchObject({ est_time: "3 hours", source: "desk call", base_cost_kes: 450, max_weight_kg: null });
  });
});

describe("duplicate checks", () => {
  it("finds a listed transporter or place whatever the capitals", () => {
    expect(findProvider([{ id: "2nk", name: "2NK Sacco", type: "matatu_sacco" }], "2nk sacco")?.id).toBe("2nk");
    const zone = { id: "ZONE_NKR_MAIN", name: "Nakuru Main Stage", town: "Nakuru", county: "Nakuru", type: "stage" };
    expect(findZone([zone], "nakuru main stage ", "NAKURU")).toBe(zone);
    expect(findZone([zone], "Nakuru Main Stage", "Naivasha")).toBeUndefined();
  });
});

describe("countyOf", () => {
  it("knows listed towns, and towns named like their county", () => {
    const zones = [{ id: "ZONE_ELD_MAIN", name: "Eldoret Main Stage", town: "Eldoret", county: "Uasin Gishu", type: "stage" }];
    expect(countyOf("eldoret", zones)).toBe("Uasin Gishu");
    expect(countyOf("Kisii ", zones)).toBe("Kisii");
    expect(countyOf("Naivasha", zones)).toBeUndefined();
  });
});

describe("zonesByUse", () => {
  it("puts the busiest town first, and its busiest place first", () => {
    const zone = (id: string, town: string) => ({ id, name: id, town, county: town, type: "stage" });
    const rate = (origin_zone_id: string, destination_zone_id: string) => ({
      provider_id: "p",
      origin_zone_id,
      destination_zone_id,
      base_cost_kes: 1,
      cost_per_kg_kes: 0,
      est_time: "1 day",
      max_weight_kg: null,
      source: "x",
    });
    const zones = [zone("thika", "Thika"), zone("nbi1", "Nairobi"), zone("nbi2", "Nairobi")];
    expect(zonesByUse({ zones, rates: [rate("nbi2", "thika"), rate("nbi2", "nbi1")] }).map(({ id }) => id)).toEqual(["nbi2", "nbi1", "thika"]);
    expect(zonesByUse({ zones, rates: [rate("nbi2", "thika"), rate("nbi2", "nbi1"), { ...rate("nbi1", "thika"), provider_id: "own" }] }, "own")[0]!.id).toBe("nbi1");
  });
});

describe("safeLink", () => {
  it("only allows web links", () => {
    expect(safeLink("https://shop.example.com/o/1")).toBe("https://shop.example.com/o/1");
    expect(safeLink("javascript:alert(1)")).toBeNull();
    expect(safeLink("not a url")).toBeNull();
    expect(safeLink(null)).toBeNull();
  });
});

describe("describeSubmission", () => {
  it("does not print undefined once the details are removed", () => {
    expect(describeSubmission({ target: "rates", payload: { redacted: true } } as never, null)).toBe("Details removed");
  });
});
