import { describe, expect, it } from "vitest";

import { safeLink } from "./format.js";
import { NO_LIMIT } from "./validation.js";
import { carriesOf, changedDetails, changedLimits, countyOf, findProvider, findZone, rateDraft } from "./submissions.js";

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
      { base_cost_kes: 350, cost_per_kg_kes: 0, max_weight_kg: 7, collection_type: "office_pickup" as const },
      { base_cost_kes: 0, cost_per_kg_kes: 29, max_weight_kg: null, collection_type: "office_pickup" as const },
    ];
    expect(rateDraft({ ...values, max_weight_kg: "7" }, listed).operation).toBe("update");
    expect(rateDraft({ ...values, max_weight_kg: NO_LIMIT }, listed)).toMatchObject({ operation: "update", payload: { max_weight_kg: null } });
    expect(rateDraft({ ...values, max_weight_kg: "10" }, listed).operation).toBe("create");
    expect(rateDraft({ ...values, max_weight_kg: "7", collection_type: "door_delivery" }, listed).operation).toBe("create");
    expect(rateDraft(values, []).operation).toBe("create");
  });

  it("trims text and turns a blank weight limit into null", () => {
    expect(rateDraft(values, []).payload).toMatchObject({ est_time: "3 hours", source: "desk call", base_cost_kes: 450, max_weight_kg: null });
  });
});

describe("corrections", () => {
  it("send only the details that changed, and null for one that was blanked", () => {
    const listed = { phone: "0722000000", hours: "Mon-Fri 8:00-17:00" };
    expect(changedDetails({ phone: "+254 722 000 000", hours: "", directions: " Ground floor " }, listed)).toEqual({ hours: null, directions: "Ground floor" });
    expect(changedDetails({ phone: "0722000000", hours: "Mon-Fri 8:00-17:00", directions: "" }, listed)).toEqual({});
  });

  it("move a kind of parcel between taken, refused and unknown", () => {
    const listed = {
      accepted: ["documents"],
      accepted_with_conditions: [{ package_type: "fragile", condition: "Pack it well" }],
      not_accepted: ["liquids", "live_animals"],
    };
    const same = carriesOf(listed);
    expect(changedLimits(same, "", listed)).toEqual({});
    expect(changedLimits({ ...same, documents: { answer: "" }, liquids: { answer: "accepted" } }, "60 cm", listed)).toEqual({
      accepted: "liquids",
      not_accepted: "live_animals",
      max_size: "60 cm",
    });
    expect(changedLimits({ ...same, liquids: { answer: "accepted_with_conditions", condition: " Declare them " } }, "", listed)).toEqual({
      accepted_with_conditions: "fragile:Pack it well;liquids:Declare them",
      not_accepted: "live_animals",
    });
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
