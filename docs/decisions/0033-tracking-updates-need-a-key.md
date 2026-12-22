# ADR 0033: Tracking updates need a key from the booking

**Status:** Accepted
**Date:** 2026-12-22

**Supersedes:** the part of [ADR 0012](0012-add-manual-tracking-event-updates.md) that let anyone
with a tracking ID add an update.

## Context

Shops want to give customers the tracking ID. But that ID was also enough to change the delivery,
so a customer or a stranger could mark a parcel as delivered or cancel it.

## Decision

- `POST /v1/deliveries` returns an `update_key`. It is shown once, and only its hash is stored.
- `POST /v1/deliveries/{tracking_id}/events` needs that key as a bearer token. Otherwise it
  answers `401`.
- Looking up a delivery still needs only the tracking ID.
- Transporters with their own login keep using the provider API.

## Rejected options

### Accounts or API keys for shops

Rejected because a shop would have to register before its first booking
([ADR 0028](0028-no-public-accounts.md)). A key for each booking protects the delivery without that.

## Consequences

- This breaks shops that send updates without a key. There were no bookings when it changed.
- A shop that loses the key can't update that delivery.
