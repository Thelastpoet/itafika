import { describe, expect, it } from "vitest";

import { friendlyError } from "./api.js";

describe("friendlyError", () => {
  it("maps a known error code to friendly copy", () => {
    const message = friendlyError(409, JSON.stringify({ error: { code: "row_exists", message: "row exists" } }));
    expect(message).toContain("already in the data");
  });

  it("falls back to the server message when the code is unknown", () => {
    expect(friendlyError(400, JSON.stringify({ error: { code: "weird", message: "Specific detail" } }))).toBe("Specific detail");
  });

  it("shows the server's message for a bad request, because it names the field", () => {
    const body = JSON.stringify({ error: { code: "invalid_request", message: "note must be 500 characters or fewer" } });
    expect(friendlyError(400, body)).toBe("note must be 500 characters or fewer");
  });

  it("uses a status-based message when the body is not JSON", () => {
    expect(friendlyError(401, "<html>")).toContain("sign-in has ended");
    expect(friendlyError(500, "")).toBe("Something went wrong. Please try again.");
  });
});
