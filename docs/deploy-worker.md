# How to deploy

This puts your own copy of Itafika on Cloudflare. If it is already running and you only want to
update it, go to [Update a running copy](#update-a-running-copy).

You need a Cloudflare account and a list of prices and places. This repository only has a small
sample, and [Itafika's own list isn't published](../DATA-TERMS.md).

## Set it up for the first time

Run every command from the top folder of the project.

### 1. Sign in

```bash
pnpm install
pnpm --filter @itafika/worker exec wrangler login
```

### 2. Create the database and the backup storage

```bash
pnpm --filter @itafika/worker exec wrangler d1 create itafika
pnpm --filter @itafika/worker exec wrangler r2 bucket create itafika-reference-exports
```

The first command prints a `database_id`. Put it in
[`packages/worker/wrangler.jsonc`](../packages/worker/wrangler.jsonc).

In the same file, set `PUBLIC_SITE_URL` to your website. Anyone who opens the Worker's own address
is sent there. Set it to `""` if you have no separate website, and the Worker shows the
contribution pages itself.

### 3. Create the tables

```bash
pnpm --filter @itafika/worker db:migrate:remote
```

### 4. Load your data

> **Do this only on a new database.** It deletes every place, transporter and price in it, then
> loads yours. Anything approved on the review page would be lost.

Put your lists in a private folder, in [this format](../spec/data/SCHEMA.md). Then:

```bash
export ITAFIKA_DATA_DIR=/path/to/your/lists   # PowerShell: $env:ITAFIKA_DATA_DIR = "C:\path\to\your\lists"
pnpm data:validate
pnpm --filter @itafika/worker db:seed:remote
```

The last command stops if `ITAFIKA_DATA_DIR` isn't set, so the sample can't replace real data.

### 5. Protect the review page

Reviewers sign in through Cloudflare Access, which emails them a code.

1. In the Cloudflare dashboard, open **Zero Trust > Access controls > Applications** and create a
   self-hosted application.
2. Use the Worker's hostname with the path `review`. Don't leave the path empty, because that
   would put the whole API behind the sign-in.
3. Add a policy that allows only your reviewers' email addresses.
4. Give the Worker the two values it needs. Wrangler asks for each one:

   ```bash
   pnpm --filter @itafika/worker exec wrangler secret put ACCESS_TEAM_DOMAIN
   pnpm --filter @itafika/worker exec wrangler secret put ACCESS_AUD
   ```

   `ACCESS_TEAM_DOMAIN` is `https://<team name>.cloudflareaccess.com`. `ACCESS_AUD` is the
   application's audience (AUD) tag.

Until both are set, nobody can open `/review`.

### 6. Put it online

```bash
pnpm --filter @itafika/portal build
pnpm --filter @itafika/worker run deploy
```

Always build first, because the Worker serves the pages from that build. Then check it:

```bash
curl https://<your-worker-address>/v1/zones
```

## Update a running copy

1. Go through the [release checklist](release-checklist.md).
2. If there is a new file in `packages/worker/migrations/`, back up the database and apply it:

   ```bash
   pnpm --filter @itafika/worker exec wrangler d1 export itafika --remote --output=backup.sql
   pnpm --filter @itafika/worker db:migrate:remote
   ```

   Move `backup.sql` out of the project. It has private data in it.
3. Build and deploy, as in step 6.

Don't load the data again. Prices change through the review page.

## Give a transporter access

A transporter with its own system can use the [provider API](provider-api.md). This creates its
token and shows it once:

```bash
pnpm --filter @itafika/worker provider:token --provider-id mololine --display-name "Mololine Nakuru desk" --remote
```

From then on, its bookings wait for it to answer and are cancelled after 24 hours. Only do this
for a transporter that is ready to use it. Without `--remote`, the token is for your local
database.

## The website

Itafika's website is kept in a separate, private repository. It forwards `/contribute`, `/assets` and
`/v1` to the Worker, and doesn't forward `/review`.

The website uses the newest API, so update the database first, then the Worker, then the website.
Pushing to its `main` branch puts it online. Route, town, transporter and seller pages can show the
old version for up to an hour.
