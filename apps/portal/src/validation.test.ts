import { describe, expect, it } from "vitest";

import {
  buildZoneId,
  newZoneNumber,
  slugId,
  validateNewProvider,
  validateNewZone,
  validateRateForm,
} from "./validation.js";

describe("validateRateForm", () => {
  it("reports required fields", () => {
    expect(
      validateRateForm({
        provider_id: "",
        origin_zone_id: "",
        destination_zone_id: "",
        base_cost_kes: "",
        cost_per_kg_kes: "",
        est_time: "",
        max_weight_kg: "",
        drop_off_type: "",
        collection_type: "",
        source: "",
      }),
    ).toEqual({
      provider_id: "Choose who carries the parcel.",
      origin_zone_id: "Choose where the parcel starts.",
      destination_zone_id: "Choose where the parcel goes.",
      base_cost_kes: "Enter a whole number, 0 or more.",
      cost_per_kg_kes: "Enter a whole number, 0 or more.",
      est_time: "Say how long it takes.",
      drop_off_type: "Choose how they get the parcel.",
      collection_type: "Choose how the customer gets the parcel.",
      source: "Tell us how you know this.",
    });
  });
});

describe("validateRateForm origin vs destination", () => {
  const base = {
    provider_id: "mololine",
    origin_zone_id: "ZONE_NBI_CBD_01",
    destination_zone_id: "ZONE_NBI_CBD_01",
    base_cost_kes: "350",
    cost_per_kg_kes: "0",
    est_time: "3 hours",
    max_weight_kg: "",
    drop_off_type: "office_drop_off",
    collection_type: "office_pickup",
    source: "desk call",
  };

  it("rejects identical origin and destination", () => {
    expect(validateRateForm(base).destination_zone_id).toBe("Origin and destination must be different.");
  });

  it("accepts distinct origin and destination", () => {
    expect(validateRateForm({ ...base, destination_zone_id: "ZONE_NYR_STG_01" })).toEqual({});
  });
});

describe("slugId", () => {
  it("produces a backend-valid provider id", () => {
    expect(slugId("Mololine Sacco")).toBe("mololine_sacco");
    expect(slugId("  2NK Express ")).toBe("x_2nk_express");
    expect(slugId("!!!")).toBe("");
  });
});

describe("buildZoneId / newZoneNumber", () => {
  it("builds a pattern-valid zone id with the right type segment", () => {
    expect(buildZoneId("Nyeri", "stage", "481920")).toBe("ZONE_NYERI_STG_481920");
    expect(buildZoneId("Nairobi", "cbd_hub", "481920")).toBe("ZONE_NAIROBI_CBD_481920");
    expect(buildZoneId("Thika", "residential_area", "481920")).toBe("ZONE_THIKA_RES_481920");
  });

  it("gives two people adding a place in the same town different numbers", () => {
    const numbers = Array.from({ length: 20 }, newZoneNumber);
    expect(numbers.every((number) => /^[1-9][0-9]{5}$/.test(number))).toBe(true);
    expect(new Set(numbers).size).toBeGreaterThan(18);
  });
});

describe("validateNewProvider / validateNewZone", () => {
  it("requires name and mode for a provider", () => {
    expect(validateNewProvider({ name: "", type: "" })).toMatchObject({
      name: "Enter their name.",
      type: "Choose how they move parcels.",
    });
  });

  it("requires name, town, county for a place", () => {
    expect(validateNewZone({ name: "", type: "stage", town: "", county: "", lat: "", lng: "" })).toMatchObject({
      name: "Enter the place name.",
      town: "Enter the town.",
      county: "Choose the county.",
    });
  });
});
