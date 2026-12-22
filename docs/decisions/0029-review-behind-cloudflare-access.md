# ADR 0029: Cloudflare Access protects the review page

**Status:** Accepted
**Date:** 2026-12-22

## Context

Reviewers proved who they were with a long secret code (ADR 0023). A code can be lost, copied
or shared, and Cloudflare never shows a saved secret again.

## Decision

- Cloudflare Access signs the reviewer in. Who may review is a list of emails in Cloudflare.
- The page and its actions share one path, `/review`, so one Access rule covers both.
  `/v1` keeps only what the public and providers may call.
- The Worker checks the signature, team, application and expiry of the token Access adds to
  each request, and refuses anything else. The page stays closed if the Access rule is missing.
- `POST` is accepted only from the review page's own origin, because the browser sends the
  Access cookie by itself.
- The public website does not forward `/review`.

## Rejected options

### Protect only the page

Rejected because the actions behind it could still be called directly.

### Trust that Access ran, without checking its token

Rejected because a missing or changed rule would open the page to everyone.

## Consequences

- The reviewer's email is stored with each decision. Only `/review` returns it; the public
  export does not.
- `MODERATOR_TOKENS` is no longer used and can be deleted.
- `/review` answers `401` in local development, where Access does not run. The tests cover it
  with their own signing keys.
