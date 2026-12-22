import { describe, expect, it } from "vitest";

import { safeLink } from "./format.js";
import { NO_LIMIT } from "./validation.js";
import { countyOf, findProvider, findZone, rateDraft } from "./submissions.js";

const values = {
  provider_id: "mololine",
  origin_zone_id: "ZONE_NBI_CBD_01",
  destination_zone_id: "ZONE_NKR_MAIN",
  base_cost_kes: "450",
  cost_per_kg_kes: "0",
  est_time: " 3 hours ",
  max_weight_kg: "",
  drop_off_type: "office_drop_off",
  collection_type: "office_pickup",
  source: " desk call ",
};

describe("rateDraft", () => {
  it("replaces the listed price for the same weight, and adds one for any other weight", () => {
    const listed = [
      { base_cost_kes: 350, cost_per_kg_kes: 0, max_weight_kg: 7 },
      { base_cost_kes: 0, cost_per_kg_kes: 29, max_weight_kg: null },
    ];
    expect(rateDraft({ ...values, max_weight_kg: "7" }, listed).operation).toBe("update");
    expect(rateDraft({ ...values, max_weight_kg: NO_LIMIT }, listed)).toMatchObject({ operation: "update", payload: { max_weight_kg: null } });
    expect(rateDraft({ ...values, max_weight_kg: "10" }, listed).operation).toBe("create");
    expect(rateDraft(values, []).operation).toBe("create");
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

describe("safeLink", () => {
  it("only allows web links", () => {
    expect(safeLink("https://shop.example.com/o/1")).toBe("https://shop.example.com/o/1");
    expect(safeLink("javascript:alert(1)")).toBeNull();
    expect(safeLink("not a url")).toBeNull();
    expect(safeLink(null)).toBeNull();
  });
});
