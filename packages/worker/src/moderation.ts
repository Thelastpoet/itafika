import { formatConditions, parseConditions } from "@itafika/core";
import type {
  RateRemovalRequest,
  Submission,
  SubmissionCreateRequest,
  SubmissionDetail,
  SubmissionOperation,
  SubmissionStatus,
  SubmissionTarget,
} from "@itafika/core";

import { createSubmissionId, REDACTION_MARKER } from "./policy.js";
import { parsePhone, parseText } from "./validation.js";

export type { Submission, SubmissionOperation, SubmissionStatus, SubmissionTarget } from "@itafika/core";
export type SubmissionInput = SubmissionCreateRequest;

type SubmissionRow = Omit<Submission, "payload"> & { payload: string };
type Payload = Record<string, unknown>;
type ReferenceRow = Record<string, string | number | null>;

interface TargetRules {
  /** Columns that identify a row, in the order they appear in `change_log.row_key`. */
  keyColumns: readonly string[];
  /** Returns the full row to store, or null if the payload is not valid. */
  parse(payload: Payload, operation: SubmissionOperation): ReferenceRow | null;
  /** Rows in other tables that this one points at. */
  references(row: ReferenceRow): { table: "providers" | "zones" | "modes"; id: string }[];
}

const SOURCE_MAX_LENGTH = 500;
const CONDITIONS_MAX_LENGTH = 1000;
const SLUG_ID_RE = /^[a-z][a-z0-9_]*$/;
const ZONE_ID_RE = /^ZONE_[A-Z0-9]+_(CBD|STG|RES)_[0-9]{2,6}$/;
const ZONE_TYPES = new Set<unknown>(["cbd_hub", "stage", "residential_area"]);
const COLLECTION_TYPES = new Set<unknown>(["office_pickup", "door_delivery"]);
const DROP_OFF_TYPES = new Set<unknown>(["office_drop_off", "shop_pickup"]);
const PACKAGE_TYPES_RE = /^[a-z][a-z0-9_]*(;[a-z][a-z0-9_]*)*$/;

/**
 * New rows must follow the id format. Updates only name a row that already exists, and
 * some of the first ids (ZONE_ELD_MAIN, 2nk) are older than the format.
 */
function parseId(value: unknown, format: RegExp, operation: SubmissionOperation): string | null {
  const id = parseText(value);
  return id !== null && (operation === "update" || format.test(id)) ? id : null;
}

/**
 * Reads the optional text fields of a payload. One left out of an update stays as it is, and null
 * clears it. Returns null if any is not valid.
 */
function parseOptional(payload: Payload, fields: Record<string, (value: unknown) => string | null>): ReferenceRow | null {
  const row: ReferenceRow = {};
  for (const [field, parse] of Object.entries(fields)) {
    if (payload[field] === undefined) continue;
    row[field] = payload[field] === null ? null : parse(payload[field]);
    if (row[field] === null && payload[field] !== null) return null;
  }
  return row;
}

function parsePackageTypes(value: unknown): string | null {
  const types = parseText(value, SOURCE_MAX_LENGTH);
  return types !== null && PACKAGE_TYPES_RE.test(types) ? types : null;
}

function parseConditionList(value: unknown): string | null {
  const conditions = parseConditions(parseText(value, CONDITIONS_MAX_LENGTH) ?? "");
  return conditions && formatConditions(conditions);
}

/** What someone needs before they go to a place, each with the day it was checked (ADR 0042). */
const PLACE_DETAILS = ["directions", "phone", "hours"];

function isWholeKes(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function isNumberBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && value >= min && value <= max;
}

const TARGETS: Record<SubmissionTarget, TargetRules> = {
  rates: {
    // A route has one price for each weight band (ADR 0034) and way to collect (ADR 0041).
    keyColumns: ["provider_id", "origin_zone_id", "destination_zone_id", "max_weight_kg", "collection_type"],
    parse(p) {
      const provider_id = parseText(p.provider_id);
      const origin_zone_id = parseText(p.origin_zone_id);
      const destination_zone_id = parseText(p.destination_zone_id);
      const est_time = parseText(p.est_time);
      const source = parseText(p.source, SOURCE_MAX_LENGTH);
      const max_weight_kg = p.max_weight_kg ?? null;
      if (provider_id === null || origin_zone_id === null || destination_zone_id === null) return null;
      if (est_time === null || source === null) return null;
      if (!isWholeKes(p.base_cost_kes) || !isWholeKes(p.cost_per_kg_kes)) return null;
      if (max_weight_kg !== null && !isNumberBetween(max_weight_kg, Number.MIN_VALUE, Number.MAX_VALUE)) return null;
      if (!COLLECTION_TYPES.has(p.collection_type)) return null;
      if (p.drop_off_type !== undefined && !DROP_OFF_TYPES.has(p.drop_off_type)) return null;
      return {
        provider_id,
        origin_zone_id,
        destination_zone_id,
        base_cost_kes: p.base_cost_kes,
        cost_per_kg_kes: p.cost_per_kg_kes,
        est_time,
        max_weight_kg,
        collection_type: p.collection_type as string,
        // Left out of an update, it stays as it is.
        ...(p.drop_off_type !== undefined && { drop_off_type: p.drop_off_type as string }),
        source,
      };
    },
    references: (row) => [
      { table: "providers", id: String(row.provider_id) },
      { table: "zones", id: String(row.origin_zone_id) },
      { table: "zones", id: String(row.destination_zone_id) },
    ],
  },
  zones: {
    keyColumns: ["id"],
    parse(p, operation) {
      const id = parseId(p.id, ZONE_ID_RE, operation);
      const name = parseText(p.name);
      const town = parseText(p.town);
      const county = parseText(p.county);
      const { lat, lng } = p;
      if (id === null || name === null || town === null || county === null) return null;
      if (!ZONE_TYPES.has(p.type)) return null;
      const details = parseOptional(p, {
        directions: (value) => parseText(value),
        phone: parsePhone,
        hours: (value) => parseText(value),
      });
      if (details === null) return null;
      const row = { id, name, type: p.type as string, town, county, ...details };
      // Left out of an update, the map location stays as it is.
      if (operation === "update" && lat === undefined && lng === undefined) return row;
      if (lat === null && lng === null) return { ...row, lat, lng };
      if (!isNumberBetween(lat, -5, 5) || !isNumberBetween(lng, 33, 42)) return null;
      return { ...row, lat, lng };
    },
    references: () => [],
  },
  providers: {
    keyColumns: ["id"],
    parse(p, operation): ReferenceRow | null {
      const id = parseId(p.id, SLUG_ID_RE, operation);
      const name = parseText(p.name);
      const type = parseText(p.type);
      const { reliability_score = operation === "create" ? null : undefined } = p;
      if (id === null || name === null || type === null) return null;
      if (reliability_score !== undefined && reliability_score !== null && !isNumberBetween(reliability_score, 0, 1)) return null;
      const limits = parseOptional(p, {
        not_accepted: parsePackageTypes,
        accepted: parsePackageTypes,
        accepted_with_conditions: parseConditionList,
        max_size: (value) => parseText(value),
      });
      return limits && { id, name, type, ...(reliability_score !== undefined && { reliability_score }), ...limits };
    },
    references: (row) => [{ table: "modes", id: String(row.type) }],
  },
  modes: {
    keyColumns: ["id"],
    parse(p, operation) {
      const id = parseId(p.id, SLUG_ID_RE, operation);
      const label = parseText(p.label);
      const source = parseText(p.source, SOURCE_MAX_LENGTH);
      const hasDescription = p.description !== undefined && p.description !== null && p.description !== "";
      const description = hasDescription ? parseText(p.description, SOURCE_MAX_LENGTH) : null;
      if (id === null || label === null || source === null) return null;
      if (hasDescription && description === null) return null;
      return { id, label, description, source };
    },
    references: () => [],
  },
};

function toSubmission(row: SubmissionRow): Submission {
  const payload = row.payload === REDACTION_MARKER ? { redacted: true } : (JSON.parse(row.payload) as Payload);
  return { ...row, payload };
}

/** IS, because a price with no weight limit has NULL in its key. */
const matches = (columns: readonly string[]) => columns.map((column) => `${column} IS ?`).join(" AND ");

async function loadRow(db: D1Database, target: SubmissionTarget, row: ReferenceRow): Promise<Payload | null> {
  const { keyColumns } = TARGETS[target];
  return await db
    .prepare(`SELECT * FROM ${target} WHERE ${matches(keyColumns)}`)
    .bind(...keyColumns.map((column) => row[column]))
    .first<Payload>();
}

const rowKeyOf = (target: SubmissionTarget, row: ReferenceRow) => TARGETS[target].keyColumns.map((column) => row[column]).join("|");

async function referencesExist(db: D1Database, target: SubmissionTarget, row: ReferenceRow): Promise<boolean> {
  const references = TARGETS[target].references(row);
  if (references.length === 0) return true;
  const found = await db.batch(references.map(({ table, id }) => db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).bind(id)));
  return found.every(({ results }) => results.length > 0);
}

/** Thrown when a new place asks for an id that another place has, or has asked for. */
export class PlaceIdTaken extends Error {}

/**
 * Stores a submission for review, or returns null if the payload is not valid. A price
 * names its places by id, so two different new places must never share one: the later
 * submission is refused. Sending the same place again returns the first submission.
 */
export async function createSubmission(db: D1Database, input: SubmissionInput, now: string): Promise<Submission | null> {
  const payload = TARGETS[input.target].parse(input.payload, input.operation);
  if (payload === null) return null;

  const submission: Submission = {
    id: createSubmissionId(),
    target: input.target,
    operation: input.operation,
    payload,
    source: input.source,
    submitted_by: input.submitted_by,
    status: "pending",
    submitted_at: now,
    reviewed_by: null,
    reviewed_at: null,
    review_note: null,
  };
  const values = [submission.id, input.target, input.operation, JSON.stringify(payload), input.source, input.submitted_by, now];
  const insert = "INSERT INTO submissions (id, target, operation, payload, source, submitted_by, status, submitted_at)";

  if (input.target !== "zones" || input.operation !== "create") {
    await db.prepare(`${insert} VALUES (?,?,?,?,?,?,'pending',?)`).bind(...values).run();
    return submission;
  }

  // Old reviewed payloads are replaced by plain text (REDACTION_MARKER), which is not JSON.
  const sameId = "target = 'zones' AND operation = 'create' AND CASE WHEN json_valid(payload) THEN json_extract(payload, '$.id') END = ?8";
  const { meta } = await db
    .prepare(
      `${insert} SELECT ?1,?2,?3,?4,?5,?6,'pending',?7
       WHERE NOT EXISTS (SELECT 1 FROM zones WHERE id = ?8) AND NOT EXISTS (SELECT 1 FROM submissions WHERE ${sameId})`,
    )
    .bind(...values, payload.id)
    .run();
  if (meta.changes > 0) return submission;

  const repeat = await db
    .prepare(
      `SELECT * FROM submissions
       WHERE target = 'zones' AND operation = 'create' AND status = 'pending' AND payload = ? AND source = ? AND submitted_by = ?`,
    )
    .bind(JSON.stringify(payload), input.source, input.submitted_by)
    .first<SubmissionRow>();
  if (!repeat) throw new PlaceIdTaken();
  return toSubmission(repeat);
}

/** The pending queue is oldest first; reviewed submissions are newest first. */
export async function listSubmissions(
  db: D1Database,
  status?: SubmissionStatus,
  target?: SubmissionTarget,
  limit = 100,
): Promise<Submission[]> {
  const order = status === "pending" ? "ASC" : "DESC";
  const { results } = await db
    .prepare(
      `SELECT * FROM submissions
       WHERE (?1 IS NULL OR status = ?1) AND (?2 IS NULL OR target = ?2)
       ORDER BY submitted_at ${order}, id ${order}
       LIMIT ?3`,
    )
    .bind(status ?? null, target ?? null, limit)
    .all<SubmissionRow>();
  return results.map(toSubmission);
}

export async function getSubmission(db: D1Database, id: string): Promise<Submission | null> {
  const row = await db.prepare("SELECT * FROM submissions WHERE id = ?").bind(id).first<SubmissionRow>();
  return row ? toSubmission(row) : null;
}

export async function getSubmissionDetails(db: D1Database, id: string): Promise<SubmissionDetail | null> {
  const submission = await getSubmission(db, id);
  if (!submission) return null;
  const row = TARGETS[submission.target].parse(submission.payload, submission.operation);
  return { submission, current_row: row ? await loadRow(db, submission.target, row) : null };
}

export type ReviewResult =
  | { ok: true; submission: Submission }
  | { ok: false; reason: "not_found" | "already_reviewed" | "invalid_payload" | "row_exists" | "row_missing" | "row_changed" };

// True only inside the batch that approved the submission: approved, not yet logged.
// If two reviewers act together, the second batch matches nothing.
const NEWLY_APPROVED = `EXISTS (SELECT 1 FROM submissions WHERE id = ? AND status = 'approved')
  AND NOT EXISTS (SELECT 1 FROM change_log WHERE submission_id = ?)`;

function writeRow(db: D1Database, submission: Submission, row: ReferenceRow): D1PreparedStatement {
  const { target, operation, id } = submission;
  const { keyColumns } = TARGETS[target];
  const columns = Object.keys(row);

  if (operation === "create") {
    return db
      .prepare(`INSERT INTO ${target} (${columns.join(", ")}) SELECT ${columns.map(() => "?").join(", ")} WHERE ${NEWLY_APPROVED}`)
      .bind(...columns.map((column) => row[column]), id, id);
  }

  const changed = columns.filter((column) => !keyColumns.includes(column));
  return db
    .prepare(
      `UPDATE ${target} SET ${changed.map((column) => `${column} = ?`).join(", ")}
       WHERE ${matches(keyColumns)} AND ${NEWLY_APPROVED}`,
    )
    .bind(...changed.map((column) => row[column]), ...keyColumns.map((column) => row[column]), id, id);
}

/** Dates the town a reviewed zone or rate belongs to, so every town has a date (ADR 0011). */
function markTownReviewed(db: D1Database, submission: Submission, row: ReferenceRow, now: string): D1PreparedStatement[] {
  if (submission.target !== "zones" && submission.target !== "rates") return [];
  const zoneId = submission.target === "zones" ? row.id : row.destination_zone_id;
  return [
    db
      .prepare(
        `INSERT INTO freshness (town, last_updated)
         SELECT town, ? FROM zones WHERE id = ? AND ${NEWLY_APPROVED}
         ON CONFLICT (town) DO UPDATE SET last_updated = excluded.last_updated`,
      )
      .bind(now.slice(0, 10), zoneId, submission.id, submission.id),
  ];
}

export async function approveSubmission(
  db: D1Database,
  id: string,
  reviewer: string,
  reviewNote: string | null,
  now: string,
  expected?: Payload | null,
): Promise<ReviewResult> {
  const submission = await getSubmission(db, id);
  if (!submission) return { ok: false, reason: "not_found" };
  if (submission.status !== "pending") return { ok: false, reason: "already_reviewed" };

  const { target, operation } = submission;
  const suggested = TARGETS[target].parse(submission.payload, operation);
  if (suggested === null) return { ok: false, reason: "invalid_payload" };
  // Approving a price or a place's details is checking them, but only those sent (ADR 0039, ADR 0042).
  const today = now.slice(0, 10);
  const row: ReferenceRow = { ...suggested };
  if (target === "rates") row.checked_on = today;
  if (target === "zones") {
    for (const detail of PLACE_DETAILS) if (detail in suggested) row[`${detail}_checked_on`] = suggested[detail] === null ? null : today;
  }

  const currentRow = await loadRow(db, target, row);
  if (operation === "create" && currentRow) return { ok: false, reason: "row_exists" };
  if (operation === "update" && !currentRow) return { ok: false, reason: "row_missing" };
  if (!(await referencesExist(db, target, row))) return { ok: false, reason: "invalid_payload" };

  // Use database column names only. Check the same snapshot again inside the
  // batch so an intervening edit cannot approve, write or log a stale suggestion.
  const snapshot = currentRow as ReferenceRow | null;
  const columns = Object.keys(snapshot ?? {});
  if (snapshot && (!expected || columns.some((key) => expected[key] !== snapshot[key]))) {
    return { ok: false, reason: "row_changed" };
  }
  const guard = snapshot ? ` AND EXISTS (SELECT 1 FROM ${target} WHERE ${matches(columns)})` : "";
  const rowKey = rowKeyOf(target, row);
  try {
    const [approved] = await db.batch([
      db
        .prepare(
          "UPDATE submissions SET status = 'approved', reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE id = ? AND status = 'pending'" + guard,
        )
        .bind(reviewer, now, reviewNote, id, ...Object.values(snapshot ?? {})),
      writeRow(db, submission, row),
      ...markTownReviewed(db, submission, row, now),
      db
        .prepare(
          `INSERT INTO change_log (target, operation, row_key, before, after, source, changed_by, submission_id, changed_at)
           SELECT ?,?,?,?,?,?,?,?,? WHERE ${NEWLY_APPROVED}`,
        )
        .bind(
          target,
          operation,
          rowKey,
          currentRow ? JSON.stringify(currentRow) : null,
          JSON.stringify(row),
          submission.source,
          reviewer,
          id,
          now,
          id,
          id,
        ),
    ]);
    if (approved.meta.changes === 0) {
      const pending = (await getSubmission(db, id))?.status === "pending";
      return { ok: false, reason: pending ? "row_changed" : "already_reviewed" };
    }
  } catch (error) {
    // Another submission created the same row, or removed one this row points at, after the checks above.
    if (error instanceof Error && /UNIQUE constraint/i.test(error.message)) return { ok: false, reason: "row_exists" };
    if (error instanceof Error && /constraint/i.test(error.message)) return { ok: false, reason: "invalid_payload" };
    throw error;
  }

  return { ok: true, submission: (await getSubmission(db, id))! };
}

/**
 * Removes one listed price and keeps it in the change log (ADR 0040). `rate` is the row the reviewer
 * saw. If another reviewer has corrected it since, it stays.
 */
export async function removeRate(
  db: D1Database,
  { rate, note }: RateRemovalRequest,
  reviewer: string,
  now: string,
): Promise<{ ok: true; removed: Payload } | { ok: false; reason: "not_found" | "rate_changed" }> {
  const current = (await loadRow(db, "rates", rate as ReferenceRow)) as ReferenceRow | null;
  if (!current) return { ok: false, reason: "not_found" };
  const columns = Object.keys(current);
  if (columns.some((column) => rate[column] !== current[column])) return { ok: false, reason: "rate_changed" };

  // Both statements look for the whole row, so a change made since the check above also stops them.
  const values = columns.map((column) => current[column]);
  const [logged] = await db.batch([
    db
      .prepare(
        `INSERT INTO change_log (target, operation, row_key, before, after, source, changed_by, submission_id, changed_at)
         SELECT 'rates', 'delete', ?, ?, NULL, ?, ?, NULL, ? WHERE EXISTS (SELECT 1 FROM rates WHERE ${matches(columns)})`,
      )
      .bind(rowKeyOf("rates", current), JSON.stringify(current), note, reviewer, now, ...values),
    db.prepare(`DELETE FROM rates WHERE ${matches(columns)}`).bind(...values),
  ]);
  return logged!.meta.changes > 0 ? { ok: true, removed: current } : { ok: false, reason: "rate_changed" };
}

export async function rejectSubmission(
  db: D1Database,
  id: string,
  reviewer: string,
  reviewNote: string,
  now: string,
): Promise<ReviewResult> {
  const { meta } = await db
    .prepare(
      "UPDATE submissions SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE id = ? AND status = 'pending'",
    )
    .bind(reviewer, now, reviewNote, id)
    .run();

  const submission = await getSubmission(db, id);
  if (!submission) return { ok: false, reason: "not_found" };
  if (meta.changes === 0) return { ok: false, reason: "already_reviewed" };
  return { ok: true, submission };
}
