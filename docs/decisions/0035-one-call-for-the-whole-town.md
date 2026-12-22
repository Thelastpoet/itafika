# ADR 0035: One call returns every option in the customer's town

**Status:** Accepted
**Date:** 2026-12-22

## Context

A quote was for one exact place. Each transporter has its own office in a town, so a shop that asked
for Nyeri stage never saw the courier with an office down the road. To show every option, a shop had
to call once for each place in the town.

## Decision

- `POST /v1/quotes` takes `destination_town` instead of `destination_zone_id`. A shop sends one or
  the other.
- Either way, the answer has every transporter with a place to collect in that town.
- If the shop sends an exact place and a transporter serves it, only that place is offered for that
  transporter. The others offer their own places.
- Places with the same price, time and drop-off are one quote, with all of them in
  `collection_points`. The shop can book one of them with `collection_zone_id`.
- Door delivery is offered only to the exact place the shop sent.
- Town names are compared without capitals, spaces, hyphens and apostrophes.

## Rejected options

### One quote for each office

Rejected because a transporter with 20 offices at one price would fill the checkout with 20 copies
of the same choice.

### Only add `destination_town`, and leave `destination_zone_id` as it was

Rejected because shops already using the API would keep missing options.

## Consequences

- Shops that send a place get more quotes than before, some for other places in the town. Each quote
  has always said where to collect.
- Two towns must not share a name, as in ADR 0031.
