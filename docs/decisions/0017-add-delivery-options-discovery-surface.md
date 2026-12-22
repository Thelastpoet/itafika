# ADR 0017: Let shops see who serves a town

**Status:** Accepted (2026-06-10)
**Date:** 2026-06-09

## Context

A shop needed an exact place and a weight before it could see anything. A customer often wants to
know first who delivers to their town.

## Decision

Add `GET /v1/options`. For a starting place and a town, it lists the transporters, their type of
transport, where they hand over parcels and a starting price. It takes no weight, and its price
can't be booked. `POST /v1/quotes` gives the real one.

Places also get a `county`, and `/v1/zones` can be filtered by town and county.

## Rejected options

### Let `/v1/quotes` work without a weight

Rejected because the price would sometimes be real and sometimes not.

### Have shops ask for a quote to every place in a town

Rejected because it takes many calls, and still needs a weight.

## Consequences

- Adapters can have a `coverage()` method. A transporter without it isn't listed.
