# ADR 0018: Store who collects the parcel

**Status:** Superseded by [ADR 0025](0025-delivery-orchestration-boundary.md)
**Date:** 2026-06-09

> Itafika no longer takes these details. The shop keeps them, and shares them with the transporter
> through its own page if it needs to.

## Context

An office may ask for the name and ID number of the person collecting a parcel. Someone else may
collect it, and there may be instructions such as "call first".

## Decision

Add optional fields to a booking for instructions, an ID number and another person who may
collect.

## Rejected options

### Put instructions in the package description

Rejected because they are read by different people.

### Require an ID number for every office pickup

Rejected because not every office asks for one.

## Consequences

- The database still has these columns. New bookings don't fill them, and the daily job empties
  them once a delivery ends.
