# ADR 0043: Accepted, refused or unknown

**Status:** Accepted
**Date:** 2026-12-28

## Context

We recorded only what a transporter refuses ([ADR 0037](0037-what-a-transporter-refuses.md)).
People could read a missing item as accepted.

## Decision

- A transporter can also have `accepted`, the types it says it takes.
- A type in neither list is unknown, and pages say to ask first.
- A type can't be in both lists.
- `max_size` is the largest parcel, in the transporter's own words.

## Rejected options

### Leave out transporters when the answer is unknown

Rejected because we know little about most of them, so almost every option would disappear.

### Length, width and height as numbers

Rejected for now. Transporters describe size in different ways, such as "fits under a seat".

## Consequences

- Only a known refusal removes a quote. Size never does.
