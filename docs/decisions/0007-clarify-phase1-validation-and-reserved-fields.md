# ADR 0007: Make the contract match what the API does

**Status:** Accepted
**Date:** 2026-06-08

## Context

The contract had old ID formats in its examples, left out some errors, and listed a field that
nothing used.

## Decision

Correct the contract instead of the code:

- describe the ID formats and use them in every example
- add the missing errors, such as `400` for a badly formed tracking ID
- remove the unused `query` field from the place search
- say that `package_type` is accepted but not used yet

## Rejected options

### Explain the differences somewhere else

Rejected because people should be able to trust the contract alone.

### Remove `package_type`

Rejected because it may be useful for sorting or filtering later.

## Consequences

- A later version can start using `package_type` without changing the request.
