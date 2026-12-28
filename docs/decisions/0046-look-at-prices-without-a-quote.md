# ADR 0046: Look at prices without a quote

**Status:** Accepted
**Date:** 2026-12-28

## Context

The website's route pages show prices at four weights. They asked for quotes, so every visit by a
search engine saved quotes nobody would book and added to the empty searches
([ADR 0045](0045-learn-from-empty-searches-and-wrong-prices.md)).

## Decision

- `GET /v1/prices` returns the same options as `POST /v1/quotes`, for one town and weight.
- It saves and counts nothing, so its prices have no `quote_id` and can't be booked or reported.
- It has the same limit on lookups ([ADR 0030](0030-code-is-open-data-is-not.md)).

## Rejected options

### Use `/v1/options`

Rejected because it has only a starting price, not the price for a weight.

### Return several weights in one call

Rejected because it would make the price list faster to copy.

## Consequences

- A checkout still needs `POST /v1/quotes`.
