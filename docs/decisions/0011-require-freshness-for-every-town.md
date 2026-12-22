# ADR 0011: Every town has an "updated" date

**Status:** Accepted
**Date:** 2026-06-08

## Context

Some towns had no date, so `/v1/freshness` left them out.

## Decision

Every town in `zones.csv` must also be in `freshness.csv`. `pnpm data:validate` checks this.

## Rejected options

### Leave the date optional

Rejected because nobody could tell a missing town from a mistake.

### Work the date out from the prices

Rejected because a price's source is free text, not a date.

## Consequences

- Adding a town means adding its date too.
