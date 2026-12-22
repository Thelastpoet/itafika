# ADR 0006: Say "delivery", not "shipment"

**Status:** Accepted
**Date:** 2026-06-08

## Context

The first version of the API called a booked parcel a "shipment". People in Kenya say "delivery".

## Decision

Use "delivery" everywhere: `/v1/deliveries`, the `Delivery` type and the docs. No shop used the
API yet, so nothing broke.

## Rejected options

### Keep "shipment"

Rejected because changing it later would break shops.

### "Parcel", "consignment" or "dispatch"

Rejected because "parcel" is the item, not the booking, and the other two are jargon.

## Consequences

- Another rename would need a new API version.
