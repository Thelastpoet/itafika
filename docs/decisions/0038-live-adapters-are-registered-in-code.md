# ADR 0038: Transporters with their own system are listed in one file

**Status:** Accepted
**Date:** 2026-12-22

## Context

The adapter contract says how to connect a transporter's own system, but the Worker always used the
price list. A finished adapter had nowhere to go.

## Decision

- `packages/worker/src/providers.ts` lists live adapters by transporter ID. Quotes, options and
  bookings all use it. A transporter that isn't there uses the price list.
- An adapter gets the listed prices too, to use when its system is down.
- A transporter that doesn't answer in 5 seconds is left out of that answer.
- If a live booking fails, the shop gets `502` and nothing is saved, so it can try the same quote
  again.

## Rejected options

### Choose the adapter in the database

Rejected because an adapter is code. A row pointing at code that isn't deployed would only fail
later.

## Consequences

- Connecting a transporter needs a deployment.
- If a transporter's system took a booking but its answer was lost, a retry could book twice. An
  adapter must send the quote ID as a unique key where the system allows it.
