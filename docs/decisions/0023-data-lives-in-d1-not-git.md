# ADR 0023: Keep the data in the database, not in Git

**Status:** Accepted, partially superseded by [ADR 0030](0030-code-is-open-data-is-not.md) (the public export)
**Date:** 2026-06-15

**Supersedes:** the CSV files as the main copy in [ADR 0003](0003-datastore.md), and the pull
requests in [ADR 0020](0020-non-developer-data-contribution-via-form-to-pr.md).

## Context

Prices change often. A pull request, a merge and a reload is too slow and too technical when a
SACCO raises one price by 50 shillings. Git did give us two useful things: a record of who changed
what, and a copy anyone could download.

## Decision

- D1 is the main copy of the data.
- People suggest changes online. Nothing goes live until a reviewer approves it.
- A change log records who changed what, when, the source, and the values before and after. It is
  never edited.
- The data is exported every day. This was first a public download. Since ADR 0030 it is a private
  backup.

## Rejected options

### Keep the CSV files as the main copy

Rejected because the database would always be behind them.

### Move to the database without a change log

Rejected because nobody could check where a price came from.

### Publish suggestions without a review

Rejected because wrong prices would go live, even from the transporters themselves.

## Consequences

- `spec/data/` is only a sample.
- Backups are now our job.
