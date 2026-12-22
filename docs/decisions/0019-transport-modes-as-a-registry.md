# ADR 0019: Keep types of transport as data

**Status:** Accepted (2026-06-10)
**Date:** 2026-06-09

## Context

The types of transport, such as bus or shuttle, were a fixed list in the API contract. Adding one
meant a code change and a release.

## Decision

Store them as data, listed by `GET /v1/modes`. A transporter's type must be one of them.

Tracking statuses stay a fixed list, because the code depends on them.

## Rejected options

### Add to the fixed list each time

Rejected because it needs a release for every new type.

### Accept any text

Rejected because the same type would be spelled in several ways.

## Consequences

- No code may treat one type of transport specially.
- Shops must cope with a type they haven't seen before.
