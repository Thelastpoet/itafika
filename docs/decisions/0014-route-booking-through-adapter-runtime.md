# ADR 0014: Book through an adapter

**Status:** Accepted
**Date:** 2026-06-09

## Context

A booking was recorded without involving the transporter's adapter.

## Decision

`POST /v1/deliveries` calls the adapter's `book()`, and stores the transporter's reference and
the first status it returns.

- Each quote remembers its transporter's ID, so the right adapter is used.
- The quote is checked before `book()` is called, so an expired or used quote is never sent.
- The database allows one delivery for each quote. If two bookings arrive together, the second
  is told that the quote can't be booked.

## Rejected options

### Find the transporter by its name

Rejected because names change and can repeat. IDs don't.

### Show the transporter's ID and reference to shops

Rejected for now because no shop needs them. They can be added later without breaking anything.

## Consequences

- A live adapter only has to write `book()`.
