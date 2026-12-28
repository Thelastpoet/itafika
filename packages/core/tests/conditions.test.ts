import { describe, expect, it } from "vitest";
import { formatConditions, parseConditions } from "../src/conditions.js";

describe("parcel conditions", () => {
  it("are written as text and read back, whatever the condition says", () => {
    const conditions = [
      { package_type: "fragile", condition: "Pack it well: box, then tape; declare it" },
      { package_type: "liquids", condition: "Declare them" },
    ];
    expect(formatConditions(conditions)).toBe("fragile:Pack it well: box, then tape, declare it;liquids:Declare them");
    expect(parseConditions(formatConditions(conditions))).toEqual([{ package_type: "fragile", condition: "Pack it well: box, then tape, declare it" }, conditions[1]]);
  });

  it("need a type and what to do", () => {
    for (const text of ["", "fragile", "fragile:", "fragile: ", "Fragile:Pack it", "fragile:Pack it;"]) expect(parseConditions(text), text).toBeNull();
  });
});
