// Creates a portal account for a provider and shows its sign-in token once.
// Only the token's SHA-256 hash is stored.
//
//   pnpm --filter @itafika/worker provider:token --provider-id mololine --display-name "Mololine Nakuru desk"
//
// Writes to the local database unless --remote is given.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    "provider-id": { type: "string" },
    "display-name": { type: "string" },
    "account-id": { type: "string" },
    remote: { type: "boolean", default: false },
  },
});

function stop(message) {
  console.error(message);
  process.exit(1);
}

const providerId = values["provider-id"]?.trim();
const displayName = values["display-name"]?.trim();
const accountId = values["account-id"] ?? `pa_${randomBytes(12).toString("hex")}`;
if (!providerId || !displayName) stop('Usage: --provider-id <id> --display-name "<name>" [--account-id pa_<24 hex>] [--remote]');
if (displayName.length > 120) stop("--display-name must be 120 characters or fewer");
if (!/^pa_[a-f0-9]{24}$/.test(accountId)) stop("--account-id must look like pa_ followed by 24 hex characters");

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = join(dirname(createRequire(import.meta.url).resolve("wrangler/package.json")), "bin/wrangler.js");
const quote = (value) => `'${value.replaceAll("'", "''")}'`;

function query(sql) {
  const args = [wrangler, "d1", "execute", "itafika", values.remote ? "--remote" : "--local", "--json", "--command", sql];
  try {
    return JSON.parse(execFileSync(process.execPath, args, { cwd: packageDir, encoding: "utf8" }))[0].results;
  } catch (error) {
    return stop(`The database command failed.\n${error.stdout || error.message}`);
  }
}

if (query(`SELECT id FROM providers WHERE id = ${quote(providerId)}`).length === 0) stop(`Unknown provider "${providerId}"`);

const token = randomBytes(32).toString("base64url");
const tokenHash = createHash("sha256").update(token).digest("hex");
query(
  `INSERT INTO provider_accounts (id, provider_id, display_name, token_hash, status, created_at) VALUES (${[
    accountId,
    providerId,
    displayName,
    tokenHash,
    "active",
    new Date().toISOString(),
  ]
    .map(quote)
    .join(", ")})`,
);

console.error(`Created ${accountId} for ${providerId} in the ${values.remote ? "hosted" : "local"} database.`);
console.error("Copy the token now. It is not stored and cannot be shown again:");
console.log(token);
