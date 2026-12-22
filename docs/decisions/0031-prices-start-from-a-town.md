# ADR 0031: A price counts for the whole town it starts in

**Status:** Partly replaced by [0035](0035-one-call-for-the-whole-town.md) and [0036](0036-who-brings-the-parcel.md)
**Date:** 2026-12-22

## Context

Each price starts at one place, such as a bus office. A shop only got prices from the exact place
it sent as `origin_zone_id`. A shop that picked Kisumu Post Office got nothing, although two bus
companies carry parcels from Kisumu.

## Decision

- `POST /v1/quotes` and `GET /v1/options` use every price that starts in the same town as
  `origin_zone_id`.
- If a transporter has its own price from that exact place, only that one is used.
- The customer's side doesn't change. A quote is still for one collection point.
- The response and the booking keep the `origin_zone_id` the shop sent.

## Rejected options

### Add an `origin_town` field

Rejected because every shop would have to change its code to get the prices.

### Store a copy of each price for every place in a town

Rejected because one price would become dozens of rows to keep correct.

## Consequences

- Shops see more prices without changing anything.
- Two towns must not share a name. None do today.
- The shop may have to take the parcel across town, so the quote must say where
  ([ADR 0032](0032-quotes-name-the-drop-off-place.md)).
