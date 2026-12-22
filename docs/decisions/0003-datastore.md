# ADR 0003: Use Cloudflare D1 as the database

**Status:** Accepted, partially superseded by [ADR 0023](0023-data-lives-in-d1-not-git.md)
**Date:** 2026-06-08

> The choice of D1 stands. This decision also made the CSV files the main copy of the data, with
> D1 reloaded from them. ADR 0023 reversed that: D1 is now the main copy.

## Context

The API needs to look up places, transporters and prices, and to record deliveries and tracking.

## Decision

Use Cloudflare D1. The data fits SQL tables that refer to each other, Workers can use D1 directly,
and there is no separate database server to run.

## Consequences

- Migrations in `packages/worker/migrations/` define the tables.
- Another implementation can use a different database, such as Postgres.
