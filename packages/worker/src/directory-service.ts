import { nameKey } from "@itafika/core";
import type { Directory, PlaceServices, TownDetails, TransporterDetails } from "@itafika/core";

import { nameKeySql, toProvider, toZone, type ProviderRow, type ZoneRow } from "./db.js";

// Towns, places and transporters, never prices: the price list must not be copied from here (ADR 0030).

/** Every place a transporter has a price from or to, and what it does there. */
const SERVED = `served AS (
  SELECT provider_id, origin_zone_id AS zone_id, CASE drop_off_type WHEN 'shop_pickup' THEN 'sender_pickup' ELSE 'drop_off' END AS service FROM rates
  UNION
  SELECT provider_id, destination_zone_id, CASE collection_type WHEN 'door_delivery' THEN 'door_delivery' ELSE 'collection' END FROM rates
)`;

type Service = PlaceServices[number];
// The order a parcel goes through them.
const SERVICES: readonly Service[] = ["sender_pickup", "drop_off", "collection", "door_delivery"];
const inOrder = (services: readonly Service[]) => SERVICES.filter((service) => services.includes(service));

export async function listDirectory(db: D1Database): Promise<Directory> {
  const [towns, transporters] = await db.batch([
    db.prepare(
      `WITH ${SERVED}
       SELECT town, max(county) AS county, count(DISTINCT provider_id) AS transporters,
              count(DISTINCT CASE WHEN service IN ('drop_off', 'collection') THEN zones.id END) AS offices
       FROM zones LEFT JOIN served ON zone_id = zones.id GROUP BY town ORDER BY town`,
    ),
    db.prepare(
      `WITH ${SERVED}
       SELECT providers.id, providers.name, providers.type, count(DISTINCT town) AS towns
       FROM providers LEFT JOIN served ON provider_id = providers.id LEFT JOIN zones ON zones.id = zone_id
       GROUP BY providers.id ORDER BY towns DESC, providers.name`,
    ),
  ]);
  return {
    towns: (towns!.results as { town: string; county: string | null; transporters: number; offices: number }[]).map(({ county, ...row }) =>
      county ? { ...row, county } : row,
    ),
    transporters: transporters!.results as Directory["transporters"],
  };
}

export async function getTown(db: D1Database, name: string): Promise<TownDetails | null> {
  const found = await db
    .prepare(`SELECT town, county FROM zones WHERE ${nameKeySql("town")} = ? ORDER BY county IS NULL LIMIT 1`)
    .bind(nameKey(name))
    .first<{ town: string; county: string | null }>();
  if (!found) return null;
  const { town, county } = found;

  /** Towns at the other end of prices that start or end here. */
  const others = (here: string, there: string) =>
    db
      .prepare(
        `SELECT DISTINCT far.town FROM rates JOIN zones AS near ON near.id = ${here} JOIN zones AS far ON far.id = ${there}
         WHERE near.town = ?1 AND far.town <> ?1 ORDER BY far.town`,
      )
      .bind(town);
  const [zones, served, to, from] = await db.batch([
    db.prepare("SELECT * FROM zones WHERE town = ? ORDER BY name").bind(town),
    db
      .prepare(
        `WITH ${SERVED}
         SELECT zone_id, providers.id, providers.name, service FROM served
         JOIN zones ON zones.id = zone_id JOIN providers ON providers.id = provider_id
         WHERE town = ? ORDER BY providers.name`,
      )
      .bind(town),
    others("origin_zone_id", "destination_zone_id"),
    others("destination_zone_id", "origin_zone_id"),
  ]);

  const serving = served!.results as { zone_id: string; id: string; name: string; service: Service }[];
  const towns = (result: D1Result) => (result.results as { town: string }[]).map((row) => row.town);
  return {
    town,
    ...(county && { county }),
    places: (zones!.results as unknown as ZoneRow[]).map((zone) => ({
      ...toZone(zone),
      transporters: Object.values(Object.groupBy(serving.filter(({ zone_id }) => zone_id === zone.id), ({ id }) => id)).map((rows) => ({
        name: rows![0]!.name,
        services: inOrder(rows!.map(({ service }) => service)),
      })),
    })),
    transporters: [...new Map(serving.map(({ id, name: transporter }) => [id, { id, name: transporter }])).values()],
    sends_to: towns(to!),
    receives_from: towns(from!),
  };
}

export async function getTransporter(db: D1Database, id: string): Promise<TransporterDetails | null> {
  const [provider, zones, limit] = await db.batch([
    db.prepare("SELECT * FROM providers WHERE id = ?").bind(id),
    db.prepare(`WITH ${SERVED} SELECT zones.*, group_concat(service) AS services FROM zones JOIN served ON zone_id = zones.id
         WHERE provider_id = ? GROUP BY zones.id ORDER BY town, name`).bind(id),
    db.prepare("SELECT max(max_weight_kg) AS heaviest, count(*) AS prices, count(max_weight_kg) AS limited FROM rates WHERE provider_id = ?").bind(id),
  ]);
  const row = provider!.results[0] as unknown as ProviderRow | undefined;
  if (!row) return null;
  const { name, type, not_accepted, accepted, accepted_with_conditions, max_size } = toProvider(row);
  const { heaviest, prices, limited } = limit!.results[0] as { heaviest: number | null; prices: number; limited: number };
  const places = (zones!.results as unknown as (ZoneRow & { services: string })[]).map((zone) => ({
    ...toZone(zone),
    services: inOrder(zone.services.split(",") as Service[]),
  }));
  return {
    id,
    name,
    type,
    ...(not_accepted && { not_accepted: [...not_accepted] }),
    ...(accepted && { accepted: [...accepted] }),
    ...(accepted_with_conditions && { accepted_with_conditions: [...accepted_with_conditions] }),
    ...(max_size && { max_size }),
    ...(heaviest !== null && prices === limited && { max_weight_kg: heaviest }),
    places,
  };
}
