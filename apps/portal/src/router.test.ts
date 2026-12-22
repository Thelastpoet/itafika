import { describe, expect, it } from "vitest";

import { matchRoute } from "./router.js";

describe("matchRoute", () => {
  it("opens the home page at / and /contribute", () => {
    expect(matchRoute("/")).toBe("contribute-home");
    expect(matchRoute("/contribute/")).toBe("contribute-home");
  });

  it("opens the review page", () => {
    expect(matchRoute("/review/")).toBe("review");
  });

  it("shows not found for unknown paths", () => {
    expect(matchRoute("/nope")).toBe("not-found");
    expect(matchRoute("/staff")).toBe("not-found");
  });
});
