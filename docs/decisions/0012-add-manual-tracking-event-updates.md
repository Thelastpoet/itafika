# ADR 0012: Let a shop update tracking by hand

**Status:** Accepted. [ADR 0033](0033-tracking-updates-need-a-key.md) replaces the part without
sign-in.
**Date:** 2026-06-08

## Context

After a booking, nothing could change the delivery's status.

## Decision

Add `POST /v1/deliveries/{tracking_id}/events`. The caller sends the next status, and the Worker
adds the time. A status can only move forward.

The route has no sign-in, because shops have no accounts. Anyone who has the tracking ID can use
it.

## Rejected options

### Wait until transporters are connected

Rejected because tracking would stay unusable until then.

### Let the caller overwrite the status

Rejected because the history would be lost.

## Consequences

- Shops must keep tracking IDs private.
- [ADR 0026](0026-provider-answers-pending-bookings.md) sets which status may follow which.
