# ADR 0025: Customers' details stay with the shop

**Status:** Accepted
**Date:** 2026-06-19

**Supersedes:** [ADR 0018](0018-capture-delivery-instructions-and-collection-identity.md), and the
part of [ADR 0024](0024-data-classification-and-protection.md) that expected personal details in
bookings.

## Context

Itafika sits between shops and transporters. It needs to know which parcel goes where, but not who
the customer is.

## Decision

- **The shop** keeps the customer, the order, the payment and contact details.
- **The transporter** carries the parcel and hands it over.
- **Itafika** keeps the route, the quote, the transporter's answer, the tracking and the shop's
  reference.

A booking carries only:

- `shop_order_ref`: the shop's own order number
- `shop_handoff_url`: an optional link to a page the shop controls, where the transporter can see
  what it needs

## Consequences

- A leak from Itafika wouldn't expose customers' names or phone numbers.
- Old columns for contact details are left empty, and the daily job clears what was in them.
