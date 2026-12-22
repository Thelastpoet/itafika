export const QUOTE_ID_RE = /^qt_[a-f0-9]{24}$/;
export const TRACKING_ID_RE = /^trk_[a-f0-9]{32}$/;

export const QUOTE_TTL_HOURS = 24;
export const PROVIDER_TASK_TTL_HOURS = 24;

/** Replaces private text past its retention date in columns that cannot be NULL. */
export const REDACTION_MARKER = "[redacted-retention]";

function opaqueId(prefix: string, hexLength: number): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, hexLength)}`;
}

export function createQuoteId(): string {
  return opaqueId("qt", 24);
}

export function createTrackingId(): string {
  return opaqueId("trk", 32);
}

export function createUpdateKey(): string {
  return opaqueId("key", 32);
}

export function createSubmissionId(): string {
  return opaqueId("sub", 24);
}

export function createProviderBookingTaskId(): string {
  return opaqueId("pbt", 24);
}

export function addHours(iso: string, hours: number): string {
  return new Date(Date.parse(iso) + hours * 60 * 60 * 1000).toISOString();
}

export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * 24 * 60 * 60 * 1000).toISOString();
}

export function quoteExpiresAt(createdAt: string): string {
  return addHours(createdAt, QUOTE_TTL_HOURS);
}

export function safeUtcTimestampKey(iso: string): string {
  return new Date(iso).toISOString().replace(/:/g, "-").replace(/\.\d{3}Z$/, "Z");
}
