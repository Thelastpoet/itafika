# ADR 0041: Office and door prices on one route

**Status:** Accepted
**Date:** 2026-12-28

## Context

A transporter could have only one price between two places at one weight. A company that offers both
office collection and door delivery had to leave one out. A search by town also hid door delivery,
because a door price is only for the exact place it names ([ADR 0031](0031-prices-start-from-a-town.md)).

## Decision

- A price is now identified by its transporter, route, weight limit and way to collect.
- `POST /v1/quotes` takes `include_door_delivery` with a `destination_town`. It adds the door
  prices inside that town.
- A door quote names its `delivery_point`, the only place it delivers to.

## Rejected options

### Always return door prices for a town

Rejected because a shop that ignores `delivery_point` could promise delivery to the wrong estate.

### Treat a door price as good for the whole town

Rejected because a rider charges by distance.

## Consequences

- Shops that don't ask for door prices see no change.
- Correcting or removing a price needs its `collection_type`.
