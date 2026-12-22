import type { TrackingEvent, TrackingStatus } from "./types.js";

export const TRACKING_STATUS_FLOW = [
  "booking_requested",
  "booking_confirmed",
  "package_picked",
  "in_transit",
  "at_sorting_hub",
  "ready_for_pickup",
  "delivered",
  "delivery_cancelled",
] as const satisfies readonly TrackingStatus[];

/** Statuses that describe the parcel itself, in the order they can happen. */
export const PHYSICAL_TRACKING_STATUSES = [
  "package_picked",
  "in_transit",
  "at_sorting_hub",
  "ready_for_pickup",
  "delivered",
] as const satisfies readonly TrackingStatus[];

export type PhysicalTrackingStatus = (typeof PHYSICAL_TRACKING_STATUSES)[number];

export function isTrackingStatus(value: unknown): value is TrackingStatus {
  return (TRACKING_STATUS_FLOW as readonly unknown[]).includes(value);
}

export function isPhysicalTrackingStatus(value: unknown): value is PhysicalTrackingStatus {
  return (PHYSICAL_TRACKING_STATUSES as readonly unknown[]).includes(value);
}

export function latestTrackingStatus(history: readonly Pick<TrackingEvent, "status">[]): TrackingStatus | null {
  return history.at(-1)?.status ?? null;
}

/**
 * The one rule for moving a delivery forward (ADR 0012, ADR 0025):
 * a booking is confirmed or cancelled first; a confirmed parcel may skip steps it does
 * not have, such as a sorting hub, but never moves back; it can be cancelled only
 * before pickup; `delivered` and `delivery_cancelled` are final.
 */
export function canAdvanceTrackingStatus(current: TrackingStatus, next: TrackingStatus): boolean {
  if (current === "booking_requested") return next === "booking_confirmed" || next === "delivery_cancelled";
  if (current === "booking_confirmed") return next === "delivery_cancelled" || isPhysicalTrackingStatus(next);
  if (!isPhysicalTrackingStatus(current) || !isPhysicalTrackingStatus(next)) return false;
  return PHYSICAL_TRACKING_STATUSES.indexOf(next) > PHYSICAL_TRACKING_STATUSES.indexOf(current);
}
