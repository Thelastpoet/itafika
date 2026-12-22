import { describe, expect, it } from "vitest";

import { TRACKING_STATUS_FLOW, canAdvanceTrackingStatus, latestTrackingStatus } from "../src/index.js";

describe("tracking lifecycle helpers", () => {
  it("exposes the universal status order", () => {
    expect(TRACKING_STATUS_FLOW).toEqual([
      "booking_requested",
      "booking_confirmed",
      "package_picked",
      "in_transit",
      "at_sorting_hub",
      "ready_for_pickup",
      "delivered",
      "delivery_cancelled",
    ]);
  });

  it("returns the latest status from tracking history", () => {
    expect(
      latestTrackingStatus([
        { status: "package_picked", at: "2026-06-08T08:00:00.000Z" },
        { status: "in_transit", at: "2026-06-08T08:10:00.000Z" },
      ]),
    ).toBe("in_transit");
  });

  it("allows forward movement and rejects regression", () => {
    expect(canAdvanceTrackingStatus("booking_requested", "booking_confirmed")).toBe(true);
    expect(canAdvanceTrackingStatus("booking_confirmed", "delivery_cancelled")).toBe(true);
    expect(canAdvanceTrackingStatus("booking_confirmed", "in_transit")).toBe(true);
    expect(canAdvanceTrackingStatus("package_picked", "booking_confirmed")).toBe(false);
    expect(canAdvanceTrackingStatus("delivered", "ready_for_pickup")).toBe(false);
    expect(canAdvanceTrackingStatus("in_transit", "in_transit")).toBe(false);
  });

  it("lets a parcel skip steps it does not have, but not be cancelled after pickup", () => {
    expect(canAdvanceTrackingStatus("package_picked", "ready_for_pickup")).toBe(true);
    expect(canAdvanceTrackingStatus("package_picked", "delivery_cancelled")).toBe(false);
    expect(canAdvanceTrackingStatus("booking_requested", "package_picked")).toBe(false);
    expect(canAdvanceTrackingStatus("delivery_cancelled", "booking_confirmed")).toBe(false);
  });
});
