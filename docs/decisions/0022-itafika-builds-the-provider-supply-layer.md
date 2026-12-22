# ADR 0022: Give transporters without software a way in

**Status:** Accepted
**Date:** 2026-06-15

## Context

The plan was to connect to transporters' own systems. Most have none. SACCOs, bus parcel desks and
boda riders work by phone, at a counter or on WhatsApp. The few couriers with systems need
Itafika least.

## Decision

Itafika provides the missing part itself, for two kinds of transporter:

- **Without software:** a simple way to give prices and to accept bookings.
- **With software:** the [adapter contract](../../spec/adapter-contract.md) or an API.

It covers prices, accepting bookings and tracking, and nothing more.

## Rejected options

### Wait for transporters to build their own systems

Rejected because most never will.

### Build full software for running a transport business

Rejected because it is a different product.

## Consequences

- Connecting to a courier's system comes last, not first.
- [ADR 0028](0028-no-public-accounts.md) later removed the sign-in pages for transporters. A
  private link for each booking will replace them.
