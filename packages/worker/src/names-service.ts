import type { ListedNames, ListedPrice } from "@itafika/core";

type ExampleRow = Record<"transporter" | "from_name" | "from_town" | "to_name" | "to_town" | "est_time" | "source", string> &
  Record<"base_cost_kes" | "cost_per_kg_kes", number>;

/**
 * The names the contribution form offers, most used first. It has no prices, so the price list
 * cannot be copied from here (ADR 0030), except for the one example the form's first page shows.
 */
export async function listNames(db: D1Database): Promise<ListedNames> {
  const [zones, providers, modes] = await db.batch([
    db.prepare(
      `WITH used AS (SELECT origin_zone_id AS id FROM rates UNION ALL SELECT destination_zone_id FROM rates),
            places AS (SELECT id, count(*) AS prices FROM used GROUP BY id)
       SELECT zones.id, name, type, town, county FROM zones LEFT JOIN places ON places.id = zones.id
       ORDER BY sum(coalesce(prices, 0)) OVER (PARTITION BY town) DESC, town, coalesce(prices, 0) DESC, name`,
    ),
    db.prepare(
      `SELECT id, name, type FROM providers
       LEFT JOIN (SELECT provider_id, count(*) AS prices FROM rates GROUP BY provider_id) ON provider_id = id
       ORDER BY coalesce(prices, 0) DESC, name`,
    ),
    db.prepare("SELECT id, label FROM modes ORDER BY id"),
  ]);
  const names = {
    zones: zones!.results as ListedNames["zones"],
    providers: providers!.results as ListedNames["providers"],
    modes: modes!.results as ListedNames["modes"],
  };

  const [first, second] = new Set(names.zones.map(({ town }) => town));
  const example = await db
    .prepare(
      `SELECT providers.name AS transporter, start.name AS from_name, start.town AS from_town, finish.name AS to_name,
              finish.town AS to_town, base_cost_kes, cost_per_kg_kes, est_time, rates.source AS source
       FROM rates
       JOIN providers ON providers.id = provider_id
       JOIN zones AS start ON start.id = origin_zone_id
       JOIN zones AS finish ON finish.id = destination_zone_id
       WHERE start.town = ? AND finish.town = ?
       ORDER BY base_cost_kes, providers.name LIMIT 1`,
    )
    .bind(first ?? "", second ?? "")
    .first<ExampleRow>();
  if (!example) return { ...names, example: null };
  const { from_name, from_town, to_name, to_town, ...price } = example;
  return { ...names, example: { ...price, from: { name: from_name, town: from_town }, to: { name: to_name, town: to_town } } };
}

/** The price listed for one transporter on one route, so a contributor can see what they would replace. */
export async function findListedPrice(
  db: D1Database,
  providerId: string,
  originZoneId: string,
  destinationZoneId: string,
): Promise<ListedPrice | null> {
  return await db
    .prepare("SELECT base_cost_kes, cost_per_kg_kes FROM rates WHERE provider_id = ? AND origin_zone_id = ? AND destination_zone_id = ?")
    .bind(providerId, originZoneId, destinationZoneId)
    .first<ListedPrice>();
}
