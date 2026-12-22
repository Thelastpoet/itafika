import { describe, expect, it } from "vitest";

import { matchRoute } from "./router.js";

describe("matchRoute", () => {
  it("opens the home page at / and /contribute", () => {
    expect(matchRoute("/").name).toBe("contribute-home");
    expect(matchRoute("/contribute/").name).toBe("contribute-home");
  });

  it("reads the id from a detail page", () => {
    expect(matchRoute("/staff/moderate/submissions/sub_1")).toEqual({ name: "moderate-submission", params: { id: "sub_1" } });
    expect(matchRoute("/staff/moderate/change-log").name).toBe("moderate-change-log");
  });

  it("shows not found for unknown paths and malformed ids instead of crashing", () => {
    expect(matchRoute("/nope").name).toBe("not-found");
    expect(matchRoute("/staff/provider/bookings/%E0%A4%A").name).toBe("not-found");
  });
});
