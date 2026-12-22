# ADR 0002: Keep the API contract and the code in one repository

**Status:** Accepted; the parts about data are superseded by [ADR 0023](0023-data-lives-in-d1-not-git.md)
**Date:** 2026-06-08

## Context

Anyone should be able to build their own version of Itafika from its contract, in any language.
The contract and our own code also have to stay in step.

## Decision

Both live in one repository, with the contract kept separate from the code:

- `spec/` holds the API contract, the adapter contract and the data format. It decides what is
  correct.
- `packages/` is one implementation of it.

## Consequences

- An API change starts in `spec/openapi.yaml`. The types are generated from it, and then the code
  changes.
- One pull request can change the contract, the code, the examples and the docs together.
