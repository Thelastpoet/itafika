# ADR 0009: Give each Worker file one job

**Status:** Accepted
**Date:** 2026-06-08

## Context

Routing, checking requests and reading the database were mixed together in the same files.

## Decision

Split the code in `packages/worker/src`:

| File | Its job |
|------|---------|
| `index.ts` | Routes and responses |
| `validation.ts` | Checking requests |
| `policy.ts` | ID formats and time limits |
| `*-service.ts` | What each feature does |
| `db.ts` | Database queries |

## Rejected options

### Move every rule into `packages/core`

Rejected because some rules matter only to this Worker.

### Let `db.ts` create IDs and dates

Rejected because it makes them harder to test.

## Consequences

- There are more files, but it is clear where a change belongs.
