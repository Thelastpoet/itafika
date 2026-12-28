import { describe, expect, it } from "vitest";

import { visibleOptions } from "./choices.js";
import type { Option } from "./choices.js";

const many: Option[] = [
  ...Array.from({ length: 300 }, (_, i) => ({ value: `t${i}`, label: `Transporter ${i}`, note: i % 2 ? "Bus" : "Taxi" })),
  { value: "new", label: "Someone not listed", always: true },
];
const ids = (options: Option[]) => options.map((option) => option.value);

describe("visibleOptions", () => {
  it("shows a short list whole, without a search", () => {
    const result = visibleOptions(many.slice(-5), "", "", 8);
    expect(result).toMatchObject({ searchable: false, hidden: 0 });
    expect(result.shown).toHaveLength(5);
  });

  it("keeps a long list short, with the chosen and the add option in it", () => {
    const { searchable, shown, hidden } = visibleOptions(many, "t250", "", 8);
    expect(searchable).toBe(true);
    expect(shown).toHaveLength(10);
    expect(ids(shown)).toEqual(expect.arrayContaining(["t250", "new"]));
    expect(hidden).toBe(291);
  });

  it("searches names and notes, in any word order", () => {
    expect(ids(visibleOptions(many, "", "bus 299", 8).shown)).toEqual(["t299", "new"]);
    expect(visibleOptions(many, "", "bus", 8)).toMatchObject({ hidden: 142 });
    expect(ids(visibleOptions(many, "", "nobody", 8).shown)).toEqual(["new"]);
  });

  it("ignores apostrophes in names", () => {
    const towns = ["Murang'a", "Ol’Kalou", "Nakuru"].map((town) => ({ value: town, label: town }));
    expect(ids(visibleOptions(towns, "", "muranga", 6, 0).shown)).toEqual(["Murang'a"]);
    expect(ids(visibleOptions(towns, "", "ol'k", 6, 0).shown)).toEqual(["Ol’Kalou"]);
  });

  it("can wait for a search before showing anything", () => {
    expect(ids(visibleOptions(many, "", "", 12, 0).shown)).toEqual(["new"]);
    expect(visibleOptions(many, "", "taxi", 12, 0).shown).toHaveLength(13);
  });
});
