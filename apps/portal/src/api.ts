import type {
  ChangeLogEntry,
  ProviderBookingDetail,
  ProviderBookingEventRequest,
  ProviderBookingStatus,
  ProviderBookingSummary,
  ProviderMeResponse,
  ProviderSubmissionRequest,
  ReferenceExport,
  Submission,
  SubmissionCreateRequest,
  SubmissionDetail,
  SubmissionStatus,
  SubmissionTarget,
} from "@itafika/core";

/** The most rows the API returns in one list. */
export const LIST_LIMIT = 500;

type QueryValue = string | number | boolean | null | undefined;

export interface SubmissionFilters {
  status?: SubmissionStatus;
  target?: SubmissionTarget;
}

export interface ChangeLogFilters {
  target?: SubmissionTarget;
  row_key?: string;
  limit?: number;
}

export interface ProviderBookingFilters {
  status?: ProviderBookingStatus;
}

const FRIENDLY_ERRORS: Record<string, string> = {
  row_exists: "This is already in the data, so it can't be added again.",
  row_missing: "The thing you're trying to update isn't in the data yet. Add it first.",
  id_taken: "Another place already uses this code. Reload the page and send it again.",
  rate_limited: "You're sending too quickly. Wait a minute, then try again.",
  already_reviewed: "Someone has already reviewed this.",
  invalid_task_state: "This booking has already been answered, has expired, or still needs an answer.",
  invalid_status_transition: "The delivery can't move from its current status to that one.",
  unauthorized: "That token isn't valid. Sign out, then enter it again.",
  not_found: "We couldn't find what you were looking for.",
};

export function friendlyError(status: number, body: string): string {
  try {
    const { error } = JSON.parse(body) as { error?: { code?: string; message?: string } };
    if (error?.code && FRIENDLY_ERRORS[error.code]) return FRIENDLY_ERRORS[error.code]!;
    // Validation messages name the exact field, so show them as they are.
    if (error?.message) return error.message;
  } catch {
    // Not JSON: fall through to a message based on the status.
  }
  if (status === 401) return FRIENDLY_ERRORS.unauthorized!;
  if (status === 404) return FRIENDLY_ERRORS.not_found!;
  return "Something went wrong. Please try again.";
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(friendlyError(response.status, body));
  }
  return (await response.json()) as T;
}

function buildQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query.length ? `?${query}` : "";
}

export function buildAuthorizedInit(token: string, init: RequestInit = {}): RequestInit {
  const headers = new Headers(init.headers ?? {});
  headers.set("authorization", `Bearer ${token}`);
  if (!headers.has("content-type") && init.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  return { ...init, headers };
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error("We couldn't reach Itafika. Check your connection and try again.");
  }
  return readJson<T>(response);
}

export function getReferenceExport(): Promise<ReferenceExport> {
  return fetchJson<ReferenceExport>("/v1/export");
}

export function createSubmission(input: SubmissionCreateRequest): Promise<Submission> {
  return fetchJson<Submission>("/v1/submissions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function listSubmissions(token: string, filters: SubmissionFilters = {}): Promise<{ submissions: Submission[] }> {
  return fetchJson<{ submissions: Submission[] }>(
    `/v1/submissions${buildQuery({ status: filters.status, target: filters.target, limit: LIST_LIMIT })}`,
    buildAuthorizedInit(token),
  );
}

export function getSubmission(token: string, id: string): Promise<SubmissionDetail> {
  return fetchJson<SubmissionDetail>(`/v1/submissions/${encodeURIComponent(id)}`, buildAuthorizedInit(token));
}

export function approveSubmission(token: string, id: string, note?: string): Promise<Submission> {
  return fetchJson<Submission>(`/v1/submissions/${encodeURIComponent(id)}/approve`, buildAuthorizedInit(token, {
    method: "POST",
    body: JSON.stringify(note ? { note } : {}),
  }));
}

export function rejectSubmission(token: string, id: string, note: string): Promise<Submission> {
  return fetchJson<Submission>(`/v1/submissions/${encodeURIComponent(id)}/reject`, buildAuthorizedInit(token, {
    method: "POST",
    body: JSON.stringify({ note }),
  }));
}

export function listChangeLog(token: string, filters: ChangeLogFilters = {}): Promise<{ changes: ChangeLogEntry[] }> {
  return fetchJson<{ changes: ChangeLogEntry[] }>(
    `/v1/change-log${buildQuery({ target: filters.target, row_key: filters.row_key, limit: filters.limit })}`,
    buildAuthorizedInit(token),
  );
}

export function providerMe(token: string): Promise<ProviderMeResponse> {
  return fetchJson<ProviderMeResponse>("/v1/provider/me", buildAuthorizedInit(token));
}

export function providerCreateSubmission(token: string, input: ProviderSubmissionRequest): Promise<Submission> {
  return fetchJson<Submission>("/v1/provider/submissions", buildAuthorizedInit(token, {
    method: "POST",
    body: JSON.stringify(input),
  }));
}

export function providerListBookings(
  token: string,
  filters: ProviderBookingFilters = {},
): Promise<{ bookings: ProviderBookingSummary[] }> {
  return fetchJson<{ bookings: ProviderBookingSummary[] }>(
    `/v1/provider/bookings${buildQuery({ status: filters.status, limit: LIST_LIMIT })}`,
    buildAuthorizedInit(token),
  );
}

export function providerGetBooking(token: string, id: string): Promise<ProviderBookingDetail> {
  return fetchJson<ProviderBookingDetail>(`/v1/provider/bookings/${encodeURIComponent(id)}`, buildAuthorizedInit(token));
}

export function providerAcceptBooking(token: string, id: string): Promise<ProviderBookingDetail> {
  return fetchJson<ProviderBookingDetail>(
    `/v1/provider/bookings/${encodeURIComponent(id)}/accept`,
    buildAuthorizedInit(token, { method: "POST" }),
  );
}

export function providerRejectBooking(token: string, id: string, note: string): Promise<ProviderBookingDetail> {
  return fetchJson<ProviderBookingDetail>(
    `/v1/provider/bookings/${encodeURIComponent(id)}/reject`,
    buildAuthorizedInit(token, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),
  );
}

export function providerAppendTrackingEvent(
  token: string,
  id: string,
  input: ProviderBookingEventRequest,
): Promise<ProviderBookingDetail> {
  return fetchJson<ProviderBookingDetail>(
    `/v1/provider/bookings/${encodeURIComponent(id)}/events`,
    buildAuthorizedInit(token, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  );
}
