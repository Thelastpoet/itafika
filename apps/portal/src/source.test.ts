import { describe, expect, it } from "vitest";

import { GENERAL_SOURCES, PRICE_SOURCES, joinSource, monthOptions, splitSource } from "./source.js";

describe("source text", () => {
  it.each([
    ["I called them", "December 2026", "I called them, December 2026"],
    ["It's on their website", "https://example.com/a, b", "It's on their website: https://example.com/a, b"],
    ["I work there", "", "I work there"],
  ])("joins and splits %s", (choice, detail, text) => {
    expect(joinSource(choice, detail)).toBe(text);
    expect(splitSource(text, PRICE_SOURCES)).toEqual({ choice, detail });
  });

  it("keeps the person's own words", () => {
    expect(splitSource("My cousin drives for them", GENERAL_SOURCES)).toEqual({ choice: "", detail: "My cousin drives for them" });
  });

  it("offers recent months across a new year", () => {
    expect(monthOptions(new Date(2027, 0, 31)).map((option) => option.value)).toEqual([
      "January 2027",
      "December 2026",
      "November 2026",
      "before November 2026",
    ]);
  });
});
