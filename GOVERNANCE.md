# How decisions are made

## Who decides

- **Contributors** open issues, send pull requests or suggest data. Anyone can.
- **Maintainers** review and merge pull requests, and review suggested data. They are chosen by the
  existing maintainers from people whose contributions have been good.
- **Stewards** decide the project's direction, its licence and any breaking change. For now that is
  the founder.

## What each change needs

| Change | What it needs |
|--------|---------------|
| Fixes, docs and code that doesn't change the API | A maintainer's review |
| Prices, places and transporters | A reviewer's approval on the review page |
| The API, the adapter contract or the data format | A pull request to `spec/`, a [decision record](docs/decisions/README.md), and a maintainer other than the author |
| A change that would break shops | All of that, plus a steward's approval and a plan for moving shops over |
| This document | The same as an API change, plus a steward's approval |

If maintainers can't agree, a steward decides and writes down why. A later decision can replace an
earlier one.

## Versions

The API's version is in its address (`/v1`). Within a version we only add things. A breaking
change goes into the next version, and the old one keeps working long enough for shops to move.
