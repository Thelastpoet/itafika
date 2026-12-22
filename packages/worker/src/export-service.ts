import type { ReferenceExport } from "@itafika/core";

// The only tables that may ever be published (ADR 0024).
const REFERENCE_TABLES = ["zones", "modes", "providers", "rates", "freshness"] as const;

type Rows = Record<string, unknown>[];

export async function exportReferenceData(db: D1Database, generatedAt: string): Promise<ReferenceExport> {
  // One batch, so every table is read from the same moment.
  const [zones, modes, providers, rates, freshness] = (
    await db.batch<Rows[number]>(REFERENCE_TABLES.map((table) => db.prepare(`SELECT * FROM ${table}`)))
  ).map(({ results }) => results) as [Rows, Rows, Rows, Rows, Rows];

  return {
    export_version: 1,
    generated_at: generatedAt,
    source: "itafika-d1",
    tables: { zones, modes, providers, rates, freshness },
    row_counts: {
      zones: zones.length,
      modes: modes.length,
      providers: providers.length,
      rates: rates.length,
      freshness: freshness.length,
    },
  };
}

export const REFERENCE_EXPORT_LATEST_KEY = "reference/latest.json";

export function referenceExportArchiveKey(timestampKey: string): string {
  return `reference/archive/${timestampKey}.json`;
}

export async function writeReferenceExportSnapshot(
  bucket: R2Bucket,
  exportData: ReferenceExport,
  archiveKey: string,
): Promise<void> {
  const body = JSON.stringify(exportData);
  const options = { httpMetadata: { contentType: "application/json; charset=utf-8" } };
  await Promise.all([bucket.put(REFERENCE_EXPORT_LATEST_KEY, body, options), bucket.put(archiveKey, body, options)]);
}

export async function readReferenceExportSnapshot(bucket: R2Bucket): Promise<ReferenceExport | null> {
  const object = await bucket.get(REFERENCE_EXPORT_LATEST_KEY);
  return object ? (JSON.parse(await object.text()) as ReferenceExport) : null;
}
