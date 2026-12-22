# ADR 0034: A route can have a price for each weight

**Status:** Accepted
**Date:** 2026-12-22

## Context

Bus companies and couriers charge by weight: one price up to 7 kg, another up to 10 kg, and so on.
We could store only one price for a route, so we kept the lightest one. Anything heavier got no
options.

## Decision

- A route can have several rows in `rates`, one for each weight limit. `max_weight_kg` is the
  heaviest parcel at that price. Blank means no limit.
- A parcel gets the row with the lowest limit that still takes it. With limits of 7 kg and 10 kg, a
  7.5 kg parcel gets the 10 kg price.
- Starting prices in `/v1/options` come from the lightest row of each route.
- `/v1/listed-price` returns all the prices on the route as `prices`. It used to return one `price`.
- A suggestion with a weight limit we already list replaces that price. A different limit adds one.

## Rejected options

### Choose the cheapest row that takes the parcel

Rejected because some prices have a low base and a charge for each kilogram, meant for heavy
parcels. A light parcel would get a price nobody offers.

### Store the lower limit too

Rejected because it allows gaps and overlaps between prices, and someone would have to check for
them.

## Consequences

- Shops don't need to change anything. `/v1/quotes` and `/v1/options` look the same.
- `/v1/listed-price` changes shape. Only our own form uses it.
- Nobody can remove a price through the form yet. If a weight limit itself was wrong, the old price
  has to be deleted in the database.
