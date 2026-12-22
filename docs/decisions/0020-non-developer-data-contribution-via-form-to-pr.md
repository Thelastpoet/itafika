# ADR 0020: Turn a web form into pull requests

**Status:** Superseded by [ADR 0023](0023-data-lives-in-d1-not-git.md)
**Date:** 2026-06-09

> Never built. People still add data with a web form, but it goes to a review page instead of
> GitHub.

## Context

Adding data meant using Git, which most people who know delivery prices don't.

## Decision

Build a web form that opens a pull request with the change to the CSV files. A maintainer reviews
and merges it.

## Rejected options

### Save the form straight to the database

Rejected because nobody would check the data first, and the next reload from the CSV files would
delete it.

### Build a review page

Put off as too much work at the time. ADR 0023 chose it later.
