# ADR 0040: A reviewer can remove a price

**Status:** Accepted
**Date:** 2026-12-28

## Context

A price could be added or corrected, but not removed. When a transporter stopped a route, or a
weight limit was wrong ([ADR 0034](0034-a-price-for-each-weight.md)), someone had to delete the row in
the database, and the change log missed it.

## Decision

- The review page can find a listed price and remove it. The reviewer must choose a reason.
- It removes one row: one transporter, one route, one weight limit.
- The change log keeps the old row, the reason and who removed it, as a `delete` with no `after`.
- The reviewer sends the whole row they saw. If anyone has corrected it since, nothing is removed.
- Only a reviewer can do it, through `POST /review/rates/remove`.

## Rejected options

### Mark the price as retired and keep the row

Rejected because every query would have to skip those rows, and the change log already keeps them.

### Let the public suggest a removal

Rejected for now. They can send the right price, and a new kind of suggestion means rebuilding the
suggestions table.

## Consequences

- Quotes already given can still be booked until they expire.
- If a lighter limit is removed, those parcels get the next limit's price.
