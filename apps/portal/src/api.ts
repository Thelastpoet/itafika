import type {
  EmptySearch,
  ListedNames,
  ListedPrice,
  PriceReport,
  RateRemovalRequest,
  ReferenceExport,
  Submission,
  SubmissionCreateRequest,
  SubmissionStatus,
  TransporterDetails,
  Zone,
} from "@itafika/core";

/** The most rows the API returns in one list. */
export const LIST_LIMIT = 500;

const SIGNED_OUT = "Your sign-in has ended. Reload the page to sign in again.";

const FRIENDLY_ERRORS: Record<string, string> = {
  row_exists: "This is already in the data, so it can't be added again.",
  row_missing: "The thing you're trying to update isn't in the data yet. Add it first.",
  id_taken: "Another place already uses this code. Reload the page and send it again.",
  rate_limited: "That was too many requests. Wait a minute, then try again.",
  already_reviewed: "Someone has already reviewed this.",
  unauthorized: SIGNED_OUT,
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
  return (response.status === 204 ? undefined : await response.json()) as T;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error("We couldn't reach Itafika. Check your connection and try again.");
  }
  // Cloudflare Access answers an ended sign-in by redirecting to its login page.
  if (response.type === "opaqueredirect") throw new Error(SIGNED_OUT);
  return readJson<T>(response);
}

export function getNames(): Promise<ListedNames> {
  return fetchJson<ListedNames>("/v1/names");
}

/** A transporter's prices on a route, lightest parcels first. */
export async function getListedPrices(providerId: string, originZoneId: string, destinationZoneId: string): Promise<ListedPrice[]> {
  const query = new URLSearchParams({ provider_id: providerId, origin_zone_id: originZoneId, destination_zone_id: destinationZoneId });
  return (await fetchJson<{ prices: ListedPrice[] }>(`/v1/listed-price?${query}`)).prices;
}

/** What we list about a place now, so that a correction starts from it. */
export async function getPlace(id: string, town: string): Promise<Zone | undefined> {
  const { zones } = await fetchJson<{ zones: Zone[] }>(`/v1/zones?${new URLSearchParams({ town, limit: String(LIST_LIMIT) })}`);
  return zones.find((zone) => zone.id === id);
}

export function getTransporter(id: string): Promise<TransporterDetails> {
  return fetchJson<TransporterDetails>(`/v1/directory/transporters/${encodeURIComponent(id)}`);
}

export function createSubmission(input: SubmissionCreateRequest): Promise<Submission> {
  return fetchJson<Submission>("/v1/submissions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

// Reviewing: Cloudflare Access signs the reviewer in before these reach the API (ADR 0029).

const review = <T = Submission>(path: string, body?: object) =>
  fetchJson<T>(`/review/${path}`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });

export function getReviewData(): Promise<ReferenceExport> {
  return fetchJson<ReferenceExport>("/review/data", { redirect: "manual" });
}

export function listSubmissions(status: SubmissionStatus): Promise<{ submissions: Submission[] }> {
  return fetchJson<{ submissions: Submission[] }>(`/review/submissions?status=${status}&limit=${LIST_LIMIT}`, { redirect: "manual" });
}

export function approveSubmission(id: string, currentRow?: object): Promise<Submission> {
  return review(`submissions/${encodeURIComponent(id)}/approve`, { current_row: currentRow });
}

export function rejectSubmission(id: string, note: string): Promise<Submission> {
  return review(`submissions/${encodeURIComponent(id)}/reject`, { note });
}

export async function listReports(): Promise<PriceReport[]> {
  return (await fetchJson<{ reports: PriceReport[] }>(`/review/reports?limit=${LIST_LIMIT}`, { redirect: "manual" })).reports;
}

export async function closeReport(id: number): Promise<void> {
  await review<unknown>(`reports/${id}/close`);
}

export async function listEmptySearches(): Promise<EmptySearch[]> {
  return (await fetchJson<{ searches: EmptySearch[] }>("/review/empty-searches", { redirect: "manual" })).searches;
}

export async function removeRate(input: RateRemovalRequest): Promise<void> {
  await review<unknown>("rates/remove", input);
}
