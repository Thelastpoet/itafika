import { rateAppliesToWeight } from "@itafika/core";
import type { EmptySearch, PriceReport, PriceReportReason, Rate } from "@itafika/core";

interface Search {
  fromTown: string;
  toTown: string;
  rates: readonly Rate[];
  weightKg: number;
  now: string;
}

/**
 * Counts a search that found no price, so we know which routes to add next (ADR 0045). A failure
 * here must not fail the search.
 */
export async function recordEmptySearch(db: D1Database, { fromTown, toTown, rates, weightKg, now }: Search): Promise<void> {
  // Something serves the route at this weight, but not the exact place or kind of parcel asked for.
  if (rates.some((rate) => rateAppliesToWeight(rate, weightKg))) return;
  try {
    await db
      .prepare(
        `INSERT INTO empty_searches (from_town, to_town, reason, searches, last_searched) VALUES (?,?,?,1,?)
         ON CONFLICT DO UPDATE SET searches = searches + 1, last_searched = excluded.last_searched`,
      )
      .bind(fromTown, toTown, rates.length > 0 ? "too_heavy" : "no_route", now.slice(0, 10))
      .run();
  } catch (error) {
    console.error("Could not record an empty search", error);
  }
}

export async function listEmptySearches(db: D1Database, limit: number): Promise<EmptySearch[]> {
  const { results } = await db
    .prepare("SELECT * FROM empty_searches ORDER BY searches DESC, last_searched DESC, from_town, to_town LIMIT ?")
    .bind(limit)
    .all<EmptySearch>();
  return results;
}

/**
 * Records that a quoted price is wrong. Returns false if the quote is unknown. Another price or
 * weight limit is another report, so the first one keeps the weight and price it was about.
 */
export async function reportPrice(db: D1Database, quoteId: string, reason: PriceReportReason, now: string): Promise<boolean> {
  // A quote names the places the shop and customer asked for. The price is between its own two offices.
  const { meta } = await db
    .prepare(
      `INSERT INTO price_reports (provider_id, origin_zone_id, destination_zone_id, collection_type, reason, weight_kg, max_weight_kg, cost_kes, last_reported)
       SELECT provider_id, coalesce(drop_off_zone_id, origin_zone_id), coalesce(collection_point_zone_id, destination_zone_id),
              coalesce(collection_type, 'office_pickup'), ?2, package_weight_kg, json_extract(shown, '$.max_weight_kg'), estimated_cost_kes, ?3
       FROM quotes WHERE quote_id = ?1 AND provider_id IS NOT NULL
       ON CONFLICT (provider_id, origin_zone_id, destination_zone_id, collection_type, coalesce(max_weight_kg, 0), cost_kes, reason)
       WHERE closed_at IS NULL
       DO UPDATE SET reports = reports + 1, last_reported = excluded.last_reported`,
    )
    .bind(quoteId, reason, now)
    .run();
  return meta.changes > 0;
}

type ReportRow = Omit<PriceReport, "from" | "to"> & Record<"from_name" | "from_town" | "to_name" | "to_town", string>;

export async function listPriceReports(db: D1Database, limit: number): Promise<PriceReport[]> {
  const { results } = await db
    .prepare(
      `SELECT price_reports.id, coalesce(providers.name, provider_id) AS transporter,
              coalesce(start.name, origin_zone_id) AS from_name, coalesce(start.town, origin_zone_id) AS from_town,
              coalesce(finish.name, destination_zone_id) AS to_name, coalesce(finish.town, destination_zone_id) AS to_town,
              collection_type, reason, weight_kg, max_weight_kg, cost_kes, reports, last_reported
       FROM price_reports
       LEFT JOIN providers ON providers.id = provider_id
       LEFT JOIN zones AS start ON start.id = origin_zone_id
       LEFT JOIN zones AS finish ON finish.id = destination_zone_id
       WHERE closed_at IS NULL
       ORDER BY reports DESC, last_reported DESC LIMIT ?`,
    )
    .bind(limit)
    .all<ReportRow>();
  return results.map(({ from_name, from_town, to_name, to_town, ...report }) => ({
    ...report,
    from: { name: from_name, town: from_town },
    to: { name: to_name, town: to_town },
  }));
}

export async function closePriceReport(db: D1Database, id: number, reviewer: string, now: string): Promise<boolean> {
  const { meta } = await db
    .prepare("UPDATE price_reports SET closed_at = ?, closed_by = ? WHERE id = ? AND closed_at IS NULL")
    .bind(now, reviewer, id)
    .run();
  return meta.changes > 0;
}

/** Reports that were dealt with, and searches nobody has made again, are of no use after a year. */
export async function deleteOldFeedback(db: D1Database, cutoff: string): Promise<number> {
  const results = await db.batch([
    db.prepare("DELETE FROM price_reports WHERE closed_at < ?").bind(cutoff),
    db.prepare("DELETE FROM empty_searches WHERE last_searched < ?").bind(cutoff.slice(0, 10)),
  ]);
  return results.reduce((total, { meta }) => total + meta.changes, 0);
}
