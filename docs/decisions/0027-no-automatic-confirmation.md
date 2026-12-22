# ADR 0027: Itafika never confirms a booking on a provider's behalf

**Status:** Accepted
**Date:** 2026-12-22

## Context

When a shop booked a provider that does not answer through Itafika, Itafika recorded
`booking_confirmed` and `package_picked` straight away. Nobody had contacted the provider,
so the shop and its customer were told that a parcel had been collected when it had not.

## Decision

Such a booking stays `booking_requested`. The shop asks the provider outside Itafika and
records the answer with `POST /v1/deliveries/{tracking_id}/events`: `booking_confirmed` or
`delivery_cancelled`.

## Rejected options

### Keep the automatic events and label them as assumed

Rejected because a customer reading "picked up" will act on it, whatever the label says.

### Refuse bookings with providers that have no account

Rejected because almost every provider is in that position today.

## Consequences

- Tracking shows only what someone has reported.
- A shop that never records the answer leaves the delivery at `booking_requested`.
