# ADR 0021: A reliability score is an opinion until we can measure it

**Status:** Accepted
**Date:** 2026-06-10

## Context

Every quote had a `reliability_score`, with examples like `0.98`. The docs said it adjusted itself
from real deliveries. It didn't: nothing measured anything, and the numbers were invented.

## Decision

- The score is optional. Leave it out unless there is a reason for it.
- A score that is given is someone's opinion, and is reviewed like any other data.
- The docs must not say it is measured until it is.
- Examples use round numbers such as `0.9`.

## Rejected options

### Keep it required

Rejected because people would have to make up a number.

### Remove it

Rejected because adding it back later would be another change for shops.

### Rename it

Rejected because it would have to be renamed again once it is measured.

## Consequences

- Shops must cope with a missing score.
