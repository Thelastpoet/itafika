# ADR 0028: The site has no public accounts

**Status:** Accepted
**Date:** 2026-12-22

## Context

The portal had sign-in pages for reviewers and for providers. No provider had an account
and no booking had been made, so the public "Staff sign-in" link served nobody. Shops use
the API, and suggesting data has never needed an account.

## Decision

The public site has no sign-in or registration. The provider pages are removed. The person
running Itafika reviews suggestions on one private page, `/review`, which nothing links to
([ADR 0029](0029-review-behind-cloudflare-access.md)). The `/v1/provider/*` API stays for a provider with its own system.

A provider without one will answer a booking through a private link to that booking. The
link must be impossible to guess and open only that booking. This is not built yet; until
then the shop records the answer (ADR 0027).

## Rejected options

### Registration with a phone number, password or Google account

Rejected because nobody needs it yet, and it means storing personal details.

### Keep the provider pages without a link to them

Rejected because unused pages still have to be maintained and secured.

## Consequences

- Itafika stores no personal details for sign-in.
- Accounts are worth reconsidering when a provider has enough bookings to need them in one list.
