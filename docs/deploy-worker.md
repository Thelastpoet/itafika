# How to Deploy the Worker

This guide is for maintainers who need to deploy the `@itafika/worker` package to Cloudflare.

## Preparation

Before you start, make sure:
- You have a Cloudflare account.
- You have installed `wrangler` and logged in (`wrangler login`).
- You have run `pnpm install` in the project root.

To check if you are logged in to Cloudflare, run:
```bash
pnpm --filter @itafika/worker exec wrangler whoami
```

## Step 1: Create the Database

If you haven't created a D1 database yet, run this command to create the production one:

```bash
pnpm --filter @itafika/worker exec wrangler d1 create itafika
```

Wrangler will give you a `database_id` (a long string of letters and numbers). Copy it.

## Step 2: Set the Database ID

Open [packages/worker/wrangler.jsonc](../packages/worker/wrangler.jsonc).

Find `database_id` and paste the ID you just copied.

Then create the private R2 bucket that holds the daily backup of the reference data:

```bash
pnpm --filter @itafika/worker exec wrangler r2 bucket create itafika-reference-exports
```

## Step 3: Run Migrations

To set up the tables in your remote database, run:

```bash
pnpm --filter @itafika/worker db:migrate:remote
```

## Step 4: Add Reference Data (Seed)

> **Only seed a new database.** The seed deletes every zone, provider, mode, rate and
> freshness date and reloads them from your own lists. Changes that moderators approved
> online are lost, and it fails if a provider account or booking uses a provider that is
> not in the CSV files.

`spec/data/` is only a sample. Put your own lists in a private folder, in the format
[`SCHEMA.md`](../spec/data/SCHEMA.md) describes, and point `ITAFIKA_DATA_DIR` at it. The command
stops if you don't:

```bash
export ITAFIKA_DATA_DIR=/path/to/your/lists   # PowerShell: $env:ITAFIKA_DATA_DIR = "C:\path\to\your\lists"
pnpm --filter @itafika/worker db:seed:remote
```

## Step 5: Build the Portal

The Worker serves the portal bundle from `apps/portal/dist`, so build it before every
deploy:

```bash
pnpm --filter @itafika/portal build
```

## Step 6: Deploy the API and Portal

Now you are ready to put the Worker online:

```bash
pnpm --filter @itafika/worker run deploy
```

The Worker answers every `/v1/*` path itself and serves the portal through the `ASSETS`
binding for everything else. The worker also writes reference export snapshots to the
`reference_exports` R2 bucket and runs the export cron at 02:10 UTC.

## Step 7: Give People Access

The public site has no accounts. The person running Itafika reviews suggestions at `/review`
on the Worker's own address, and Cloudflare Access signs them in (ADR 0029).

1. In the Cloudflare dashboard, create a self-hosted Access application for the Worker's
   hostname with the path `review`, and a policy that allows only the reviewers' emails.
   Never leave the path empty: that would put the whole API behind the sign-in.
2. Give the Worker the application's two values. `ACCESS_TEAM_DOMAIN` is
   `https://<team name>.cloudflareaccess.com`, and `ACCESS_AUD` is the application's audience
   (AUD) tag. Wrangler asks for each one:

   ```bash
   pnpm --filter @itafika/worker exec wrangler secret put ACCESS_TEAM_DOMAIN
   pnpm --filter @itafika/worker exec wrangler secret put ACCESS_AUD
   ```

Until both are set, `/review` answers `401` to everyone.

People use the contribution pages on the public website, which forwards them to the Worker.
`PUBLIC_SITE_URL` in `packages/worker/wrangler.jsonc` is that website: the Worker sends anyone
who opens `/` or `/contribute` at its own address there. Set it to your own site, or to an empty
string to show the pages at the Worker's address.

A provider that has its own system can answer bookings through the `/v1/provider/*` API with
a token. There are no pages for it (ADR 0028). This creates a token, shows it once, and stores only its
hash. Leave out `--remote` to add it to your local database instead:

```bash
pnpm --filter @itafika/worker provider:token --provider-id mololine --display-name "Mololine Nakuru desk" --remote
```

From then on, bookings for that provider wait for it to accept them through the API, and are cancelled if it
does not answer within 24 hours. Create a token only for a provider that will use it.

## Step 8: Test It

Once the deploy finishes, Cloudflare will give you a URL. Test it using `curl` or your browser:

```bash
curl https://<your-worker-url>/v1/zones
```

If you see a list of zones (locations), your deployment was successful!

## Summary of Commands

| Task | Local Development | Cloudflare (Production) |
|---|---|---|
| Setup Tables | `pnpm --filter @itafika/worker db:migrate:local` | `pnpm --filter @itafika/worker db:migrate:remote` |
| Add Data | `pnpm --filter @itafika/worker db:seed:local` | `pnpm --filter @itafika/worker db:seed:remote` |
| Build Portal | `pnpm --filter @itafika/portal build` | `pnpm --filter @itafika/portal build` |
| Start Server | `pnpm --filter @itafika/worker dev` | `pnpm --filter @itafika/worker run deploy` |

## Quick Tips
- Local and remote databases are separate. Changes you make while testing locally won't show up on the live site until you run the "remote" commands.
- Make sure your `wrangler.jsonc` has the correct `database_id` or your commands will fail.
