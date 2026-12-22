# ADR 0001: Use TypeScript and Cloudflare Workers

**Status:** Accepted
**Date:** 2026-06-08

## Context

Itafika mostly reads data and returns answers. It should cost little to run and need no servers
to look after, and web developers should be able to help with it.

## Decision

- The code is TypeScript, checked against types generated from
  [`spec/openapi.yaml`](../../spec/openapi.yaml).
- The API runs on Cloudflare Workers, and its data is in D1.
- Queues, Workflows and Durable Objects may be added when a feature needs them, such as retries
  or waiting for someone to answer.

## Consequences

- Contributors need Node.js, pnpm and Wrangler.
- Packages that depend on parts of Node.js that Workers lack can't be used.
