# ADR 0042: How to reach an office

**Status:** Accepted
**Date:** 2026-12-28

## Context

An office had a name and a town. That isn't enough to find it, or to know if it is open.

## Decision

- A place can have `directions`, `phone` and `hours`, with `checked_on` for all three.
- Each one is optional, and missing when unknown.
- `phone` is the office's own number, never a personal one.
- Anyone can suggest a correction. A reviewer sees what would change before approving it.

## Rejected options

### Opening hours as separate fields for each day

Rejected for now. Offices publish hours as a line of text, and nothing needs to calculate with them.

### Show the company's main number on every office

Rejected because the caller would expect to reach that office.

## Consequences

- Details go out of date, so pages show the day they were checked.
- Most offices have no details until someone sends them.
