# ADR 0039: Every quote says where its price is from

**Status:** Accepted
**Date:** 2026-12-28

**Supersedes:** the choice in [ADR 0008](0008-expose-dataset-freshness.md) to leave the date out of
quotes.

## Context

People now compare prices on the website before they go to an office. Some prices come from the
transporter's own page and some from a news report. We stored the source and the day we read it, but
nobody outside could see them. `/v1/freshness` gives a date for a town, not for a price.

## Decision

- A quote from a listed price has a `price_source`: the source as recorded, its web address if it
  has one, and `checked_on`, the day we last checked the price against that source.
- A quote has the `max_weight_kg` of its price, so people know when a heavier parcel costs more.
- `rates` has a `checked_on` column. Approving a price sets it to that day. The first prices get it
  from the end of their source ("read 2026-12-22"). Blank means we don't know.
- One option can cover several offices. It then shows the source that was checked longest ago, and
  the lowest weight limit.
- A transporter's own system gives its price directly, so those quotes have no `price_source`.

## Rejected options

### Label each price "verified" or "not verified"

Rejected because one word hides the difference between a company's page and a news report. People can
judge a named source.

### Show the date of the town

Rejected because approving one price would make every other price in the town look new.

## Consequences

- Shops don't need to change anything. The new fields are extra.
- What a contributor writes as the source is public once approved, as the
  [data terms](../../DATA-TERMS.md) say. The reviewer must reject a source with private details.
