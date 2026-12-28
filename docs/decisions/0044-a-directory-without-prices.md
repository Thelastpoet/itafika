# ADR 0044: A directory without prices

**Status:** Accepted
**Date:** 2026-12-28

## Context

People search for "parcel office in Nakuru" before they know who to send with. The website needs
pages for towns and transporters, but the full list of prices isn't public
([ADR 0030](0030-code-is-open-data-is-not.md)).

## Decision

- `GET /v1/directory` lists the towns and transporters.
- `GET /v1/directory/towns/{town}` and `GET /v1/directory/transporters/{id}` give the details.
- None of them returns a price. A price still needs a route and a weight.

## Rejected options

### Build the pages from quotes

Rejected because a town page would need hundreds of quotes, and each one is saved.

### Include the lowest price

Rejected because reading every town would then copy most of the price list.

## Consequences

- Office names, numbers and hours are easy to read in bulk. Companies publish these themselves.
- The website asks search engines to skip towns with only one transporter.
