# ADR 0016: Say where the parcel is collected

**Status:** Accepted (2026-06-10)
**Date:** 2026-06-09

## Context

Most parcels in Kenya are collected at an office or a stage. Quotes didn't say where, so a
customer couldn't choose properly.

## Decision

Add two fields to each quote:

- `collection_type`: `office_pickup` or `door_delivery`
- `collection_point`: for office pickup, the place where the customer collects

Each price records its `collection_type`. For office pickup, the collection point is the price's
destination.

## Rejected options

### Let shops work it out from the type of transport

Rejected because every shop would have to learn the same rules.

### Add an address for door delivery

Rejected because the customer's address stays with the shop
([ADR 0025](0025-delivery-orchestration-boundary.md)).

## Consequences

- Every adapter must say how the parcel is handed over.
