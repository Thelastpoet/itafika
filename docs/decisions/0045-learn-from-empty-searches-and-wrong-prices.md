# ADR 0045: Learn from empty searches and wrong prices

**Status:** Accepted
**Date:** 2026-12-28

## Context

We didn't know which routes people wanted and couldn't find. Someone who saw a wrong price had to
fill in a whole form to tell us.

## Decision

- A search with no result adds one to a count for its two towns and the reason. It keeps the last
  day it happened.
- Anyone can report a quote with one of three reasons: wrong price, not offered or wrong place.
- Reports of the same price, weight limit and reason are counted together. Any other price is its own
  report, so none hides another.
- Reviewers see both lists. A report changes nothing by itself.
- Nothing about the person is kept, and both are deleted after a year.

## Rejected options

### Use an analytics service

Rejected because it would send visitors' searches to another company.

### Hide a price after several reports

Rejected because one person could remove a competitor's prices.

## Consequences

- The counts include tests and robots, so they show what to look at first, not real demand.
