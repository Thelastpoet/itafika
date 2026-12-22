import { describe, expect, it } from "vitest";

import { nameKey, packageTypeId } from "../src/index.js";

describe("nameKey", () => {
  it("gives the same key to the ways people write a town", () => {
    expect(["Murang'a", "Murang’a", "muranga", "MURANG A"].map(nameKey)).toEqual(Array(4).fill("muranga"));
    expect(nameKey("Elgeyo-Marakwet")).toBe(nameKey("Elgeyo Marakwet"));
  });
});

describe("packageTypeId", () => {
  it("ignores capitals and spaces", () => {
    expect(["Electronics", " electronics "].map(packageTypeId)).toEqual(["electronics", "electronics"]);
    expect(packageTypeId("Power Tools")).toBe("power_tools");
  });
});
