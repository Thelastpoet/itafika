# ADR 0036: A price says who brings the parcel to the transporter

**Status:** Accepted
**Date:** 2026-12-22

## Context

[ADR 0031](0031-prices-start-from-a-town.md) made a price count for the whole town it starts in. That
is right for an office, because the shop takes the parcel there. It is wrong for a rider who comes to
the shop: a price from the town centre was offered to a shop far outside it.

## Decision

- A price has a `drop_off_type`. `office_drop_off` means the shop takes the parcel to the
  transporter. `shop_pickup` means the transporter comes for it.
- An `office_drop_off` price counts for the whole town. A `shop_pickup` price counts only from its
  exact place.
- Prices without one are `office_drop_off`, which is right for every price listed today.
- A quote shows its `drop_off_type`, and has no `drop_off_point` for `shop_pickup`.

## Rejected options

### Work it out from the type of transport

Rejected because it is a guess. A courier can do both, and a new type of transport would need a code
change.

### Work out the price from the distance

Rejected because we would be making up a price that nobody gave us.

## Consequences

- A rider needs one price for each pair of places they serve.
- The contribution form asks who brings the parcel.
