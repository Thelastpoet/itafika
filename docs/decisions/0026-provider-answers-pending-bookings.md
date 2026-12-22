# ADR 0026: One status rule, and only the provider answers a pending booking

**Status:** Accepted
**Date:** 2026-12-22

## Context

`POST /v1/deliveries/{tracking_id}/events` has no sign-in (ADR 0012). Once providers could
answer bookings on a web page, anyone with a tracking ID could use that route to confirm or
cancel a booking the provider had not seen. The provider's task stayed open, so a later
answer could contradict the tracking history.

The core package and the Worker also had different rules for which status may follow which.

## Decision

- While a provider task is `pending`, the manual events route returns
  `409 invalid_task_state`. Only the provider, or the 24-hour deadline, closes the task.
- One function in `packages/core`, `canAdvanceTrackingStatus`, holds the status rule. A
  parcel never moves back, may skip steps it does not have (such as a sorting hub), and can
  be cancelled only before pickup. `delivered` and `delivery_cancelled` are final.

## Rejected options

### Require sign-in on the manual events route now

Rejected for this change because shops have no accounts yet. It remains the right next step:
after a provider accepts, anyone with the tracking ID can still add updates.

### Make every step compulsory

Rejected because many parcels go straight from one stage to another and never reach a
sorting hub.

## Consequences

- A shop cannot cancel a booking while the provider is deciding. It can ignore the booking,
  which is cancelled after 24 hours if nobody accepts it.
- Tracking history and provider tasks can no longer disagree.
