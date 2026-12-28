# Chromium tests for the review

Run `pnpm --filter @itafika/portal build` at the repository root first. The tests load the built reviewer interface and simulate the review API. Worker tests cover the database operations separately.

Use Node 24. From this directory run the following commands.

```sh
npm ci
npx playwright install chromium
npm test
```

To use an existing Chromium executable instead of downloading one, set
`CHROMIUM_PATH` to its absolute path before running the tests.
