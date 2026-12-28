import { canAdvanceTrackingStatus, IGNORED_IN_NAMES, nameKey, parseConditions } from "@itafika/core";
import type {
  ChangeLogEntry,
  Delivery,
  DeliveryRequest,
  FreshnessEntry,
  Mode,
  PhysicalTrackingStatus,
  Provider,
  Quote,
  QuoteRequest,
  Rate,
  SubmissionTarget,
  TrackingEvent,
  TrackingEventCreateRequest,
  TrackingResponse,
  TrackingStatus,
  Zone,
  ZoneType,
} from "@itafika/core";
import { tokenHash } from "./provider-auth.js";
import type { PersistableQuote } from "./quote-service.js";

export interface ZoneRow {
  id: string;
  name: string;
  type: ZoneType;
  town: string;
  county: string | null;
  lat: number | null;
  lng: number | null;
  directions: string | null;
  phone: string | null;
  hours: string | null;
  directions_checked_on: string | null;
  phone_checked_on: string | null;
  hours_checked_on: string | null;
}

interface RateRow {
  provider_id: string;
  origin_zone_id: string;
  destination_zone_id: string;
  base_cost_kes: number;
  cost_per_kg_kes: number;
  est_time: string;
  max_weight_kg: number | null;
  collection_type: Rate["collection_type"];
  drop_off_type: NonNullable<Rate["drop_off_type"]>;
  source: string;
  checked_on: string | null;
}

interface FreshnessRow {
  town: string;
  last_updated: string;
}

export interface ProviderRow {
  id: string;
  name: string;
  type: Provider["type"];
  reliability_score: number | null;
  /** Package types separated by ";" (ADR 0037). */
  not_accepted: string | null;
  accepted: string | null;
  /** As `formatConditions()` writes them (ADR 0043). */
  accepted_with_conditions: string | null;
  max_size: string | null;
}

export function toProvider(r: ProviderRow): Provider {
  const provider: Provider = { id: r.id, name: r.name, type: r.type };
  if (r.reliability_score !== null) provider.reliability_score = r.reliability_score;
  if (r.not_accepted) provider.not_accepted = r.not_accepted.split(";");
  // If more than one list names a type, believe the strictest.
  const conditions = parseConditions(r.accepted_with_conditions ?? "")?.filter(({ package_type }) => !provider.not_accepted?.includes(package_type));
  if (conditions?.length) provider.accepted_with_conditions = conditions;
  const accepted = r.accepted
    ?.split(";")
    .filter((type) => !provider.not_accepted?.includes(type) && !conditions?.some(({ package_type }) => package_type === type));
  if (accepted?.length) provider.accepted = accepted;
  if (r.max_size) provider.max_size = r.max_size;
  return provider;
}

export interface QuoteRow {
  quote_id: string;
  provider_id: string | null;
  provider_type: Quote["provider_type"];
  provider_name: string;
  estimated_cost_kes: number;
  estimated_time: string;
  reliability_score: number | null;
  origin_zone_id: string;
  destination_zone_id: string;
  drop_off_zone_id: string | null;
  drop_off_name: string | null;
  drop_off_town: string | null;
  collection_type: Quote["collection_type"] | null;
  collection_point_zone_id: string | null;
  collection_point_name: string | null;
  collection_point_town: string | null;
  /** The places the customer can choose from, as JSON (ADR 0035). */
  collection_points: string | null;
  drop_off_type: Quote["drop_off_type"] | null;
  /** The whole quote as JSON. Null for one made before migration 0020. */
  shown: string | null;
}

/** SQL for `nameKey()` of a column. */
export function nameKeySql(column: string): string {
  return IGNORED_IN_NAMES.reduce(
    (sql, character) => `replace(${sql}, '${character.replace("'", "''")}', '')`,
    `lower(${column})`,
  );
}

export function toZone(r: ZoneRow): Zone {
  const zone: Zone = { id: r.id, name: r.name, type: r.type, town: r.town };
  if (r.county !== null && r.county !== "") zone.county = r.county;
  if (r.lat !== null && r.lng !== null) zone.coordinates = { lat: r.lat, lng: r.lng };
  const checked_on: Zone["checked_on"] = {};
  for (const detail of ["directions", "phone", "hours"] as const) {
    if (r[detail] === null) continue;
    zone[detail] = r[detail];
    const day = r[`${detail}_checked_on`];
    if (day !== null) checked_on[detail] = day;
  }
  if (Object.keys(checked_on).length > 0) zone.checked_on = checked_on;
  return zone;
}

function toRate(r: RateRow): Rate {
  return { ...r, max_weight_kg: r.max_weight_kg ?? undefined, checked_on: r.checked_on ?? undefined };
}

/** The quote the shop saw, with the place the customer chose instead of the list to choose from. */
function toBookedQuote(r: QuoteRow): Quote {
  if (r.shown === null) return toQuoteFromColumns(r);
  const { collection_points, ...quote } = JSON.parse(r.shown) as Quote;
  const chosen = collection_points?.find(({ zone_id }) => zone_id === r.collection_point_zone_id);
  return chosen ? { ...quote, collection_point: chosen } : quote;
}

function toQuoteFromColumns(r: QuoteRow): Quote {
  const quote: Quote = {
    quote_id: r.quote_id,
    provider_type: r.provider_type,
    provider_name: r.provider_name,
    estimated_cost_kes: r.estimated_cost_kes,
    estimated_time: r.estimated_time,
  };
  if (r.reliability_score !== null) quote.reliability_score = r.reliability_score;
  if (r.drop_off_type !== null) quote.drop_off_type = r.drop_off_type;
  if (r.drop_off_zone_id !== null && r.drop_off_name !== null) {
    quote.drop_off_point = { zone_id: r.drop_off_zone_id, name: r.drop_off_name };
    if (r.drop_off_town !== null) quote.drop_off_point.town = r.drop_off_town;
  }
  if (r.collection_type !== null) quote.collection_type = r.collection_type;
  if (r.collection_point_zone_id !== null && r.collection_point_name !== null) {
    quote.collection_point = { zone_id: r.collection_point_zone_id, name: r.collection_point_name };
    if (r.collection_point_town !== null) quote.collection_point.town = r.collection_point_town;
  }
  return quote;
}

export interface ZoneFilters {
  type?: ZoneType;
  town?: string;
  county?: string;
}

export async function listZones(db: D1Database, filters: ZoneFilters, limit: number, offset: number): Promise<Zone[]> {
  const clauses: string[] = [];
  const binds: (string | number)[] = [];
  if (filters.type) {
    clauses.push("type = ?");
    binds.push(filters.type);
  }
  if (filters.town) {
    clauses.push(`${nameKeySql("town")} = ?`);
    binds.push(nameKey(filters.town));
  }
  if (filters.county) {
    clauses.push(`${nameKeySql("county")} = ?`);
    binds.push(nameKey(filters.county));
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")} ` : "";
  const { results } = await db
    .prepare(`SELECT * FROM zones ${where}ORDER BY town, name, id LIMIT ? OFFSET ?`)
    .bind(...binds, limit, offset)
    .all<ZoneRow>();
  return results.map(toZone);
}

export async function searchZones(db: D1Database, q: string, limit: number, offset: number): Promise<Zone[]> {
  const key = nameKey(q);
  if (key === "") return [];
  // instr() rather than LIKE: "%" and "_" in the search text stay literal, and long
  // text cannot hit D1's pattern-length limit.
  const { results } = await db
    .prepare(
      `WITH keyed AS (SELECT *, ${nameKeySql("name")} AS name_key, ${nameKeySql("town")} AS town_key FROM zones)
       SELECT * FROM keyed
       WHERE instr(name_key, ?1) > 0 OR instr(town_key, ?1) > 0
       ORDER BY
         CASE
           WHEN name_key = ?1 OR town_key = ?1 THEN 0
           WHEN instr(name_key, ?1) = 1 OR instr(town_key, ?1) = 1 THEN 1
           ELSE 2
         END,
         town, name, id
       LIMIT ?2 OFFSET ?3`,
    )
    .bind(key, limit, offset)
    .all<ZoneRow>();
  return results.map(toZone);
}

export async function listFreshness(db: D1Database): Promise<FreshnessEntry[]> {
  const { results } = await db.prepare("SELECT town, last_updated FROM freshness ORDER BY town").all<FreshnessRow>();
  return results.map((row) => ({ town: row.town, last_updated: row.last_updated }));
}

export async function listModes(db: D1Database): Promise<Mode[]> {
  const { results } = await db
    .prepare("SELECT id, label, description FROM modes ORDER BY id")
    .all<{ id: Mode["id"]; label: string; description: string | null }>();
  return results.map((row) => {
    const mode: Mode = { id: row.id, label: row.label };
    if (row.description !== null) mode.description = row.description;
    return mode;
  });
}

/** Checks both ends of a route. The customer's end can be a place or only a town. */
export async function findRoute(
  db: D1Database,
  { origin_zone_id, destination_zone_id, destination_town }: Pick<QuoteRequest, "origin_zone_id" | "destination_zone_id" | "destination_town">,
): Promise<{ originExists: boolean; destinationTown: string | null }> {
  const destination = destination_zone_id === undefined ? `${nameKeySql("town")} = ?2` : "id = ?2";
  const row = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM zones WHERE id = ?1) AS origin,
              (SELECT town FROM zones WHERE ${destination} LIMIT 1) AS town`,
    )
    .bind(origin_zone_id, destination_zone_id ?? nameKey(destination_town ?? ""))
    .first<{ origin: number; town: string | null }>();
  return { originExists: row?.origin === 1, destinationTown: row?.town ?? null };
}

/**
 * Rates that start anywhere in the town of the place in ?1 (ADR 0031), except those where the
 * provider fetches the parcel, which count only from that exact place (ADR 0036). A provider's
 * own office at that place replaces its offices in the rest of the town.
 */
const RATES_FROM_TOWN = `
  SELECT * FROM rates
  WHERE origin_zone_id IN (SELECT id FROM zones WHERE town = (SELECT town FROM zones WHERE id = ?1))
    AND destination_zone_id <> ?1
    AND (origin_zone_id = ?1 OR (drop_off_type = 'office_drop_off' AND NOT EXISTS (
      SELECT 1 FROM rates AS own
      WHERE own.provider_id = rates.provider_id
        AND own.origin_zone_id = ?1
        AND own.destination_zone_id = rates.destination_zone_id
        AND own.collection_type = rates.collection_type
        AND own.drop_off_type = 'office_drop_off'
    )))`;

export interface RouteData {
  zones: Zone[];
  rates: Rate[];
  providers: Provider[];
}

/** Loads the places in both towns (to name each end of a route), the rates between them, and the providers. */
export async function loadRoute(db: D1Database, originZoneId: string, destinationTown: string): Promise<RouteData> {
  const [zonesRes, ratesRes, providersRes] = await db.batch<ZoneRow | RateRow | ProviderRow>([
    db
      .prepare("SELECT * FROM zones WHERE town = (SELECT town FROM zones WHERE id = ?1) OR town = ?2 ORDER BY name")
      .bind(originZoneId, destinationTown),
    db
      .prepare(`${RATES_FROM_TOWN} AND destination_zone_id IN (SELECT id FROM zones WHERE town = ?2)`)
      .bind(originZoneId, destinationTown),
    db.prepare("SELECT * FROM providers"),
  ]);
  return {
    zones: (zonesRes.results as ZoneRow[]).map(toZone),
    rates: (ratesRes.results as RateRow[]).map(toRate),
    providers: (providersRes.results as ProviderRow[]).map(toProvider),
  };
}

export async function persistQuotes(
  db: D1Database,
  quotes: PersistableQuote[],
  request: QuoteRequest,
  createdAt: string,
  expiresAt: string,
): Promise<void> {
  if (quotes.length === 0) return;
  await db.batch(
    quotes.map(({ quote: q, provider_id }) => {
      const row: Record<string, string | number | null> = {
        quote_id: q.quote_id,
        provider_id,
        provider_type: q.provider_type,
        provider_name: q.provider_name,
        estimated_cost_kes: q.estimated_cost_kes,
        estimated_time: q.estimated_time,
        reliability_score: q.reliability_score ?? null,
        origin_zone_id: request.origin_zone_id,
        // A shop that sent only a town gets quotes that always name a place (ADR 0035, ADR 0041).
        destination_zone_id: request.destination_zone_id ?? (q.collection_point ?? q.delivery_point)!.zone_id,
        package_weight_kg: request.package_weight_kg,
        created_at: createdAt,
        expires_at: expiresAt,
        collection_type: q.collection_type ?? null,
        collection_point_zone_id: q.collection_point?.zone_id ?? null,
        collection_point_name: q.collection_point?.name ?? null,
        collection_point_town: q.collection_point?.town ?? null,
        collection_points: q.collection_points ? JSON.stringify(q.collection_points) : null,
        drop_off_type: q.drop_off_type ?? null,
        drop_off_zone_id: q.drop_off_point?.zone_id ?? null,
        drop_off_name: q.drop_off_point?.name ?? null,
        drop_off_town: q.drop_off_point?.town ?? null,
        shown: JSON.stringify(q),
      };
      const columns = Object.keys(row);
      return db
        .prepare(`INSERT INTO quotes (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`)
        .bind(...Object.values(row));
    }),
  );
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && /UNIQUE constraint failed/i.test(error.message);
}

/**
 * Returns the quote row only if it is still bookable: it exists, has not expired,
 * and has not already been booked. Returns null otherwise. This runs before the
 * adapter's book() call so the service never dispatches for an invalid quote.
 */
export async function getBookableQuote(db: D1Database, quoteId: string, now: string): Promise<QuoteRow | null> {
  return db
    .prepare(
      "SELECT * FROM quotes WHERE quote_id = ? AND (expires_at IS NULL OR expires_at > ?) AND NOT EXISTS (SELECT 1 FROM deliveries WHERE deliveries.quote_id = quotes.quote_id)",
    )
    .bind(quoteId, now)
    .first<QuoteRow>();
}

/** SQL for a delivery's current status: the latest event in its log (ADR 0015). */
const LATEST_STATUS = "(SELECT status FROM tracking_events WHERE tracking_id = ?1 ORDER BY id DESC LIMIT 1)";

/** Copies the latest event onto the delivery row, so the two can never disagree. */
function syncDeliveryStatus(db: D1Database, trackingId: string): D1PreparedStatement {
  return db.prepare(`UPDATE deliveries SET status = ${LATEST_STATUS} WHERE tracking_id = ?1`).bind(trackingId);
}

export async function trackDelivery(db: D1Database, trackingId: string): Promise<TrackingResponse | null> {
  const { results } = await db
    .prepare("SELECT status, at, note FROM tracking_events WHERE tracking_id = ? ORDER BY id")
    .bind(trackingId)
    .all<{ status: TrackingStatus; at: string; note: string | null }>();

  const history = results.map(({ status, at, note }): TrackingEvent => (note === null ? { status, at } : { status, at, note }));
  const latest = history.at(-1);
  return latest ? { tracking_id: trackingId, status: latest.status, history } : null;
}

export async function appendTrackingEvent(
  db: D1Database,
  trackingId: string,
  request: TrackingEventCreateRequest,
  now: string,
  source: "manual" | "provider",
): Promise<TrackingResponse | "not_found" | "invalid_transition"> {
  const current = await trackDelivery(db, trackingId);
  if (!current) return "not_found";
  if (!canAdvanceTrackingStatus(current.status, request.status)) return "invalid_transition";

  // The insert repeats the check, so of two updates sent together only one is recorded.
  const [inserted] = await db.batch([
    db
      .prepare(
        `INSERT INTO tracking_events (tracking_id, status, at, note, source)
         SELECT ?1, ?2, ?3, ?4, ?5 WHERE ${LATEST_STATUS} = ?6`,
      )
      .bind(trackingId, request.status, now, request.note ?? null, source, current.status),
    syncDeliveryStatus(db, trackingId),
  ]);
  if (inserted.meta.changes === 0) return "invalid_transition";

  return (await trackDelivery(db, trackingId))!;
}

export interface DeliveryBookingRecordArgs {
  trackingId: string;
  /** Given to the shop once. Only its hash is stored. */
  updateKey: string;
  quoteRow: QuoteRow;
  request: DeliveryRequest;
  now: string;
  /** A provider with portal access answers a task; for any other, the shop records the answer. */
  handoff: { task: { id: string; providerId: string; expiresAt: string } } | { providerRef: string };
}

/**
 * Writes the delivery, its first events and its provider task together, so a failure
 * never leaves half a booking. Returns null if the quote was booked in the meantime.
 */
export async function recordDeliveryBooking(db: D1Database, args: DeliveryBookingRecordArgs): Promise<Delivery | null> {
  const { trackingId, updateKey, quoteRow, request, now, handoff } = args;

  const handoffStatements =
    "task" in handoff
      ? [
          db
            .prepare(
              "INSERT INTO provider_booking_tasks (id, delivery_tracking_id, provider_id, status, created_at, expires_at) VALUES (?,?,?,'pending',?,?)",
            )
            .bind(handoff.task.id, trackingId, handoff.task.providerId, now, handoff.task.expiresAt),
        ]
      : [];

  try {
    await db.batch([
      db
        .prepare(
          "INSERT INTO deliveries (tracking_id, quote_id, status, provider_ref, shop_order_ref, shop_handoff_url, created_at, update_key_hash) VALUES (?,?,'booking_requested',?,?,?,?,?)",
        )
        .bind(
          trackingId,
          request.quote_id,
          "providerRef" in handoff ? handoff.providerRef : null,
          request.shop_order_ref,
          request.shop_handoff_url ?? null,
          now,
          await tokenHash(updateKey),
        ),
      db
        .prepare("INSERT INTO tracking_events (tracking_id, status, at, source) VALUES (?,'booking_requested',?,'booking')")
        .bind(trackingId, now),
      ...handoffStatements,
      syncDeliveryStatus(db, trackingId),
      // The customer may have chosen another of the quote's places (ADR 0035).
      db
        .prepare("UPDATE quotes SET collection_point_zone_id = ?, collection_point_name = ?, collection_point_town = ? WHERE quote_id = ?")
        .bind(quoteRow.collection_point_zone_id, quoteRow.collection_point_name, quoteRow.collection_point_town, request.quote_id),
    ]);
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }

  const delivery: Delivery = {
    tracking_id: trackingId,
    update_key: updateKey,
    status: "booking_requested",
    quote: toBookedQuote(quoteRow),
    shop_order_ref: request.shop_order_ref,
    created_at: now,
  };
  if (request.shop_handoff_url !== undefined) delivery.shop_handoff_url = request.shop_handoff_url;
  return delivery;
}

export async function hasActiveProviderAccount(db: D1Database, providerId: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 AS one FROM provider_accounts WHERE provider_id = ? AND status = 'active' LIMIT 1")
    .bind(providerId)
    .first<{ one: number }>();
  return row !== null;
}

export interface ProviderBookingTaskRow {
  id: string;
  delivery_tracking_id: string;
  provider_id: string;
  provider_ref: string | null;
  status: "pending" | "accepted" | "rejected" | "expired";
  created_at: string;
  expires_at: string;
  responded_at: string | null;
  responded_by: string | null;
  response_note: string | null;
}

export async function listProviderBookingTasks(
  db: D1Database,
  providerId: string,
  status: ProviderBookingTaskRow["status"] | undefined,
  limit: number,
): Promise<ProviderBookingTaskRow[]> {
  const { results } = await db
    .prepare(
      `SELECT * FROM provider_booking_tasks
       WHERE provider_id = ?1 AND (?2 IS NULL OR status = ?2)
       ORDER BY created_at DESC, id DESC
       LIMIT ?3`,
    )
    .bind(providerId, status ?? null, limit)
    .all<ProviderBookingTaskRow>();
  return results;
}

export async function getProviderBookingTaskForProvider(
  db: D1Database,
  taskId: string,
  providerId: string,
): Promise<ProviderBookingTaskRow | null> {
  return await db
    .prepare("SELECT * FROM provider_booking_tasks WHERE id = ? AND provider_id = ?")
    .bind(taskId, providerId)
    .first<ProviderBookingTaskRow>();
}

/** Whether this key was given to the shop that booked this delivery (ADR 0033). */
export async function isUpdateKey(db: D1Database, trackingId: string, key: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 AS one FROM deliveries WHERE tracking_id = ? AND update_key_hash = ?")
    .bind(trackingId, await tokenHash(key))
    .first<{ one: number }>();
  return row !== null;
}

export async function hasPendingProviderTask(db: D1Database, trackingId: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 AS one FROM provider_booking_tasks WHERE delivery_tracking_id = ? AND status = 'pending'")
    .bind(trackingId)
    .first<{ one: number }>();
  return row !== null;
}

/**
 * Closes a pending task and moves its delivery with it: accepted confirms the booking,
 * rejected and expired cancel it. Returns false if the task was already closed, or its
 * deadline has passed (or, for expiry, has not passed yet).
 */
export async function closeProviderBookingTask(
  db: D1Database,
  task: Pick<ProviderBookingTaskRow, "id" | "delivery_tracking_id">,
  outcome: { status: "accepted" | "rejected" | "expired"; now: string; accountId?: string; note?: string },
): Promise<boolean> {
  const deliveryStatus: TrackingStatus = outcome.status === "accepted" ? "booking_confirmed" : "delivery_cancelled";
  const deadline = outcome.status === "expired" ? "expires_at <= ?2" : "expires_at > ?2";

  const [closed] = await db.batch([
    db
      .prepare(
        `UPDATE provider_booking_tasks SET status = ?1, responded_at = ?2, responded_by = ?3, response_note = ?4
         WHERE id = ?5 AND status = 'pending' AND ${deadline}`,
      )
      .bind(outcome.status, outcome.now, outcome.accountId ?? null, outcome.note ?? null, task.id),
    db
      .prepare(
        `INSERT INTO tracking_events (tracking_id, status, at, source)
         SELECT ?1, ?2, ?3, 'provider'
         WHERE ${LATEST_STATUS} = 'booking_requested'
           AND EXISTS (SELECT 1 FROM provider_booking_tasks WHERE id = ?4 AND status = ?5)`,
      )
      .bind(task.delivery_tracking_id, deliveryStatus, outcome.now, task.id, outcome.status),
    syncDeliveryStatus(db, task.delivery_tracking_id),
  ]);
  return closed.meta.changes > 0;
}

export async function appendProviderTrackingEvent(
  db: D1Database,
  task: ProviderBookingTaskRow,
  status: PhysicalTrackingStatus,
  now: string,
  note?: string,
): Promise<TrackingResponse | "invalid_task_state" | "invalid_transition"> {
  if (task.status !== "accepted") return "invalid_task_state";
  const result = await appendTrackingEvent(db, task.delivery_tracking_id, { status, note }, now, "provider");
  return result === "not_found" ? "invalid_task_state" : result;
}

type ChangeLogRow = Omit<ChangeLogEntry, "before" | "after"> & { before: string | null; after: string | null };

export async function listChangeLog(
  db: D1Database,
  filters: { target?: SubmissionTarget; row_key?: string; limit: number },
): Promise<ChangeLogEntry[]> {
  const { results } = await db
    .prepare(
      `SELECT * FROM change_log
       WHERE (?1 IS NULL OR target = ?1) AND (?2 IS NULL OR row_key = ?2)
       ORDER BY id DESC
       LIMIT ?3`,
    )
    .bind(filters.target ?? null, filters.row_key ?? null, filters.limit)
    .all<ChangeLogRow>();
  return results.map((row) => ({
    ...row,
    before: row.before === null ? null : (JSON.parse(row.before) as ChangeLogEntry["before"]),
    after: row.after === null ? null : (JSON.parse(row.after) as ChangeLogEntry["after"]),
  }));
}
