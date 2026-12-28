# ADR 0008: Show when each town was last updated

**Status:** Accepted, partially superseded by [ADR 0039](0039-every-quote-says-where-its-price-is-from.md) (the date on quotes)
**Date:** 2026-06-08

## Context

Prices go out of date. We already recorded when each town was last checked, but shops couldn't
see it.

## Decision

Add `GET /v1/freshness`, which lists each town and the date it was last updated.

## Rejected options

### Add the date to every quote

Rejected for now because it makes every answer bigger. A separate call is enough.

## Consequences

- A shop can warn customers when a price may be old.
