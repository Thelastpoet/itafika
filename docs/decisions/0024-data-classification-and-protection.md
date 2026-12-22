# ADR 0024: Separate delivery facts from booking records

**Status:** Accepted, partially superseded by [ADR 0025](0025-delivery-orchestration-boundary.md)
and [ADR 0030](0030-code-is-open-data-is-not.md) (the lists are no longer public)
**Date:** 2026-06-15

## Context

The export in [ADR 0023](0023-data-lives-in-d1-not-git.md) must never include anything about a
real order.

## Decision

There are two kinds of data:

- **Delivery facts:** places, prices, transporters and types of transport.
- **Booking records:** quotes, tracking, shop references, links and transporters' answers. These
  are always private.

The export reads only a fixed list of tables that hold delivery facts. A new table is left out
unless someone adds it.

## Rejected options

### Rely on people to check each export

Rejected because one mistake would publish private records.

## Consequences

- A transporter's entry holds only business details.
- Only the transporter that has a booking, and the people running Itafika, can see its task.
