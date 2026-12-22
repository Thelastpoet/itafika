# ADR 0037: A transporter can list what it refuses to carry

**Status:** Accepted
**Date:** 2026-12-22

## Context

Shops could send a `package_type`, but it did nothing. A company that refuses electronics was still
offered for a phone.

## Decision

- A transporter can have a `not_accepted` list, such as `electronics;liquids`.
- If the shop sends a `package_type` on that list, the transporter is left out.
- If the shop doesn't send one, the quote shows `not_accepted` so the shop can decide.
- Types are plain words, compared without capitals. There is no fixed list.

## Rejected options

### List what each transporter accepts

Rejected because most don't publish it, so a missing entry would hide a transporter that would have
taken the parcel.

### A fixed list of types

Rejected because shops running their own copy may sell things we didn't think of.

## Consequences

- An unknown type leaves nobody out. A blank list means we don't know, not that everything is
  accepted.
- Rules for one route or one weight aren't covered.
