# ADR 0013: Get every quote through an adapter

**Status:** Accepted
**Date:** 2026-06-09

## Context

The Worker worked out prices straight from the database and never called the adapters.

## Decision

Every quote now goes through an adapter. For a transporter with only a price list, the static
adapter reads the prices the Worker loads from the database.

## Rejected options

### Use adapters only for bookings

Rejected because quotes are the safer place to try them first.

### Move the price calculation into the adapters

Rejected because several adapters can share it from `packages/core`.

## Consequences

- A live connection to a transporter can be added without changing what shops receive.
- The static adapter is now part of every price lookup, so it needs good tests.
