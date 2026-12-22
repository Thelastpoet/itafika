# ADR 0010: Say which parts of the adapter contract are in use

**Status:** Accepted
**Date:** 2026-06-08

## Context

The adapter contract was written before the Worker used it. Contributors could see adapter code
that nothing called.

## Decision

Keep the contract, and say plainly which parts are in use and which aren't.

Quotes and bookings have used adapters since [ADR 0013](0013-wire-worker-to-adapter-runtime.md)
and [ADR 0014](0014-route-booking-through-adapter-runtime.md). The
[adapter contract](../../spec/adapter-contract.md) lists what is in use today.

## Rejected options

### Remove the contract until all of it is used

Rejected because people can already write and review adapters with it.

## Consequences

- The docs must never describe a planned feature as if it works.
