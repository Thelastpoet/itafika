import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { parse } from "csv-parse/sync";

const here = dirname(fileURLToPath(import.meta.url));
// spec/data is only a sample. ITAFIKA_DATA_DIR points at a private folder with the full lists.
const dataDir = process.env.ITAFIKA_DATA_DIR || join(here, "../../../spec/data");
const out = join(here, "../seed.sql");

if (process.argv.includes("--remote") && !process.env.ITAFIKA_DATA_DIR) {
  console.error("The seed deletes all reference data first, and spec/data is only a sample.");
  console.error("Set ITAFIKA_DATA_DIR to the folder with your own lists to load a hosted database.");
  process.exit(1);
}

execFileSync(process.execPath, [join(here, "validate-data.mjs")], { stdio: "inherit" });

const readCsv = (file) =>
  parse(readFileSync(join(dataDir, file), "utf8"), { columns: true, skip_empty_lines: true, trim: true });

const sql = (v) => {
  if (v === undefined || v === null || v === "") return "NULL";
  if (typeof v === "number") return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
};

const insert = (table, cols, rows) => {
  const values = rows.map((r) => `  (${cols.map((c) => sql(r[c])).join(", ")})`);
  // D1 refuses a statement over 100 KB, so a long table is loaded in parts.
  const parts = [];
  for (let i = 0; i < values.length; i += 100) {
    parts.push(`INSERT INTO ${table} (${cols.join(", ")}) VALUES\n${values.slice(i, i + 100).join(",\n")};\n`);
  }
  return parts.join("");
};

const statements = [
  "PRAGMA defer_foreign_keys = TRUE;",
  "DELETE FROM rates;",
  "DELETE FROM providers;",
  "DELETE FROM modes;",
  "DELETE FROM zones;",
  "DELETE FROM freshness;",
  insert("zones", ["id", "name", "type", "town", "county", "lat", "lng", "directions", "phone", "hours", "directions_checked_on", "phone_checked_on", "hours_checked_on"], readCsv("zones.csv")),
  insert("modes", ["id", "label", "description", "source"], readCsv("modes.csv")),
  insert("providers", ["id", "name", "type", "reliability_score", "not_accepted", "accepted", "accepted_with_conditions", "max_size"], readCsv("providers.csv")),
  insert(
    "rates",
    ["provider_id", "origin_zone_id", "destination_zone_id", "base_cost_kes", "cost_per_kg_kes", "est_time", "max_weight_kg", "collection_type", "drop_off_type", "source", "checked_on"],
    // A list without the date still has it in sources that end "read 2026-12-22", as migration 0019 does.
    readCsv("rates.csv").map((row) => ({
      ...row,
      drop_off_type: row.drop_off_type || "office_drop_off",
      checked_on: row.checked_on || row.source.match(/read (\d{4}-\d{2}-\d{2})/)?.[1],
    })),
  ),
  insert("freshness", ["town", "last_updated"], readCsv("freshness.csv")),
];

writeFileSync(out, statements.filter(Boolean).join("\n") + "\n");
console.log(`Wrote ${out}`);
