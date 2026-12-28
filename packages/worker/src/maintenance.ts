import { closeProviderBookingTask } from "./db.js";
import { deleteOldFeedback } from "./feedback-service.js";
import { addDays, REDACTION_MARKER } from "./policy.js";

export interface MaintenanceResult {
  expiredProviderTasks: number;
  deletedQuotes: number;
  redactedDeliveries: number;
  deletedRejectedSubmissions: number;
  redactedApprovedSubmissions: number;
  redactedProviderTokens: number;
  deletedFeedback: number;
}

export async function runDailyMaintenance(db: D1Database, now: string): Promise<MaintenanceResult> {
  const expiredProviderTasks = await expireProviderTasks(db, now);
  const deletedQuotes = await deleteUnusedQuotes(db, addDays(now, -7));
  const redactedDeliveries = await redactTerminalDeliveries(db);
  const deletedRejectedSubmissions = await deleteRejectedSubmissions(db, addDays(now, -365));
  const redactedApprovedSubmissions = await redactApprovedSubmissions(db, addDays(now, -365));
  const redactedProviderTokens = await redactDisabledProviderTokens(db, addDays(now, -90));
  const deletedFeedback = await deleteOldFeedback(db, addDays(now, -365));

  return {
    expiredProviderTasks,
    deletedQuotes,
    redactedDeliveries,
    deletedRejectedSubmissions,
    redactedApprovedSubmissions,
    redactedProviderTokens,
    deletedFeedback,
  };
}

async function expireProviderTasks(db: D1Database, now: string): Promise<number> {
  const { results: overdue } = await db
    .prepare(
      "SELECT id, delivery_tracking_id FROM provider_booking_tasks WHERE status = 'pending' AND expires_at <= ? ORDER BY created_at, id",
    )
    .bind(now)
    .all<{ id: string; delivery_tracking_id: string }>();

  let expired = 0;
  for (const task of overdue) {
    if (await closeProviderBookingTask(db, task, { status: "expired", now, note: "expired" })) expired += 1;
  }
  return expired;
}

async function deleteUnusedQuotes(db: D1Database, cutoff: string): Promise<number> {
  const result = await db
    .prepare(
      "DELETE FROM quotes WHERE created_at < ? AND NOT EXISTS (SELECT 1 FROM deliveries WHERE deliveries.quote_id = quotes.quote_id)",
    )
    .bind(cutoff)
    .run();
  return result.meta.changes;
}

async function redactTerminalDeliveries(db: D1Database): Promise<number> {
  const result = await db
    .prepare(
      `UPDATE deliveries
       SET sender_name = NULL,
           sender_phone = NULL,
           recipient_name = NULL,
           recipient_phone = NULL,
           package_description = NULL,
           instructions = NULL,
           sender_id_number = NULL,
           recipient_id_number = NULL,
           alternate_collector_name = NULL,
           alternate_collector_phone = NULL,
           alternate_collector_id_number = NULL
       WHERE status IN ('delivered', 'delivery_cancelled')
         AND (
           sender_name IS NOT NULL OR
           sender_phone IS NOT NULL OR
           recipient_name IS NOT NULL OR
           recipient_phone IS NOT NULL OR
           package_description IS NOT NULL OR
           instructions IS NOT NULL OR
           sender_id_number IS NOT NULL OR
           recipient_id_number IS NOT NULL OR
           alternate_collector_name IS NOT NULL OR
           alternate_collector_phone IS NOT NULL OR
           alternate_collector_id_number IS NOT NULL
         )`,
    )
    .run();
  return result.meta.changes;
}

async function deleteRejectedSubmissions(db: D1Database, cutoff: string): Promise<number> {
  const result = await db
    .prepare("DELETE FROM submissions WHERE status = 'rejected' AND reviewed_at < ?")
    .bind(cutoff)
    .run();
  return result.meta.changes;
}

async function redactApprovedSubmissions(db: D1Database, cutoff: string): Promise<number> {
  const result = await db
    .prepare(
      `UPDATE submissions
       SET payload = ?,
           source = ?,
           submitted_by = ?
       WHERE status = 'approved' AND submitted_at < ? AND payload <> ?`,
    )
    .bind(REDACTION_MARKER, REDACTION_MARKER, REDACTION_MARKER, cutoff, REDACTION_MARKER)
    .run();
  return result.meta.changes;
}

/** token_hash is unique and cannot be NULL, so the account id keeps each marker distinct. */
async function redactDisabledProviderTokens(db: D1Database, cutoff: string): Promise<number> {
  const result = await db
    .prepare(
      `UPDATE provider_accounts
       SET token_hash = ?1 || ':' || id
       WHERE status = 'disabled' AND disabled_at < ?2 AND token_hash <> ?1 || ':' || id`,
    )
    .bind(REDACTION_MARKER, cutoff)
    .run();
  return result.meta.changes;
}
