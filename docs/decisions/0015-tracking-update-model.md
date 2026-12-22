# ADR 0015: Keep one tracking history

**Status:** Accepted
**Date:** 2026-06-09

## Context

Updates can come from a booking, a shop or a transporter. They must not disagree about where the
parcel is.

## Decision

Every update is added to one history for the delivery, and nothing in it is edited. The latest
entry is the current status. Each entry records where it came from.

## Rejected options

### Keep the transporter's status separately

Rejected because there would be two answers, and a rule for choosing between them.

### Add `track()` to the static adapter

Rejected because it could only repeat what we had already recorded.

## Consequences

- A new source of updates only has to add to the history.
- A parcel that really goes backwards can't be shown.
