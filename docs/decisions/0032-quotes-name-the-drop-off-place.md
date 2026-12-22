# ADR 0032: A quote says where to take the parcel

**Status:** Accepted
**Date:** 2026-12-22

## Context

Since [ADR 0031](0031-prices-start-from-a-town.md), a price may start at another place in the
shop's town. The quote named the customer's collection point, but not where the shop takes the
parcel.

## Decision

- A quote has a `drop_off_point`: the place where its price starts.
- A price's `origin_zone_id` must be an office of that transporter, not just a place in the town.
- The drop-off point is saved with the quote, so the booking shows it too.

## Rejected options

### Return every office the transporter has in the town

Rejected for now, because we only know that the listed one takes parcels at that price.

## Consequences

- An adapter can leave `drop_off_point` out if it doesn't know the place.
- A shop near another branch may still be sent to the listed one.
