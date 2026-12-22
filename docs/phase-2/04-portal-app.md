# 04 - Portal App Shell and Shared UI

Purpose: add one hosted UI for contribution, moderation, and provider workflows.

## Files to Add

```text
apps/portal/
  package.json
  index.html
  tsconfig.json
  vite.config.ts
  src/
    main.tsx
    App.tsx
    api.ts
    router.ts
    contribute.tsx        contributor pages
    review.tsx            the private review page
    ui.tsx                shared form and table parts
    submissions.ts        builds what each form sends
```

## Package Setup

`apps/portal/package.json` starts as:

```json
{
  "name": "@itafika/portal",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "vite build",
    "dev": "vite --host 127.0.0.1",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  }
}
```

Install dependencies:

```bash
pnpm --filter @itafika/portal add react react-dom lucide-react
pnpm --filter @itafika/portal add -D typescript vite @vitejs/plugin-react vitest @types/react @types/react-dom
```

## Worker Static Assets

In `packages/worker/wrangler.jsonc`, add:

```jsonc
"assets": {
  "directory": "../../apps/portal/dist",
  "binding": "ASSETS",
  "not_found_handling": "single-page-application",
  "run_worker_first": ["/v1/*"]
}
```

In `packages/worker/src/index.ts`:

- [x] Keep all `/v1/*` routes in the Worker.
- [x] After API routing, return `env.ASSETS.fetch(request)` for non-API paths.
- [x] Do not add CORS for portal routes; app and API are same-origin.

## Contribution Routes

- [x] `/contribute`
- [x] `/contribute/rate`
- [x] `/contribute/zone`
- [x] `/contribute/provider`
- [x] `/contribute/mode`
- [x] `/contribute/success/:submissionId`

Controls:

- [x] Typed forms only, no raw JSON textarea.
- [x] Select controls for enum fields.
- [x] Number inputs for numeric fields.
- [x] Field-level validation messages.
- [x] No phone or email fields.
- [x] Successful submit shows submission id and status.

## Review Route

ADR 0028 replaced the moderator and provider pages with one private page, and ADR 0029 put it
behind Cloudflare Access.

- [x] `/review`

Rules:

- [x] Nothing on the public site links to it.
- [x] Cloudflare Access signs the reviewer in. The page holds no code or token.
- [x] Show each suggestion in plain words, with the listed price, other prices between the same towns, and what stops it being approved.
- [x] Approve and reject from the list.

## API Helper

`apps/portal/src/api.ts` must expose:

- [x] `createSubmission(input)`
- [x] `listSubmissions(status)`
- [x] `approveSubmission(id)`
- [x] `rejectSubmission(id, note)`

## Tests

- [x] Portal builds with `pnpm --filter @itafika/portal build`.
- [x] Portal typechecks with `pnpm --filter @itafika/portal typecheck`.
- [x] Form validation tests cover required fields.
- [x] API helper tests cover auth header inclusion.

## Exit Criteria

- [x] Portal serves from Worker static assets.
- [x] Contribution flow can create a pending submission.
- [x] Moderator flow can approve/reject.
- [x] Provider flow can authenticate once Track 05 exists.
