# ADR 0030: The code is open source; the data is not

**Status:** Accepted
**Date:** 2026-12-22

**Supersedes:** the public export in [ADR 0023](0023-data-lives-in-d1-not-git.md) and the
"open and exportable" class in [ADR 0024](0024-data-classification-and-protection.md).

## Context

The code can be copied by anyone, so the list of real prices is what makes Itafika worth
using. Until now the whole list could be downloaded from `/v1/export` and from `spec/data/`.

## Decision

- The code, the API contract and the adapters stay under the MIT License.
- The data is free to look up through the API, under [DATA-TERMS.md](../../DATA-TERMS.md). It
  may not be copied in bulk or resold.
- `/v1/export` and `/v1/export/latest` are removed. The full lists are served only to the
  reviewer, at `/review/data`. The daily snapshot stays in private storage as a backup.
- The contribution form gets names from `/v1/names`, and looks up one route at a time from
  `/v1/listed-price`.
- Price lookups are limited to 120 a minute from one address.
- `spec/data/` holds a small sample for development and tests.

## Rejected options

### Keep the data open under a share-alike licence

Rejected because a competitor could still take the whole list.

### Require an API key for every lookup

Rejected for now because it makes the first integration harder. It is the next step if
someone copies the list through the API.

## Consequences

- Names of places and transporters can still be listed. Prices can only be looked up.
- The limit slows down copying but cannot stop it. The terms cover the rest.
- Someone running their own Itafika supplies their own data.
- Seeding a hosted database needs `ITAFIKA_DATA_DIR`, so the sample cannot replace real data.
