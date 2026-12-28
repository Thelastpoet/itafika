import {
  isPhysicalTrackingStatus,
  isTrackingStatus,
  type CollectionType,
  type DeliveryRequest,
  type PriceReportReason,
  type ProviderAccount,
  type ProviderBookingStatus,
  type QuoteRequest,
  type RateRemovalRequest,
  type SubmissionCreateRequest,
  type SubmissionOperation,
  type SubmissionStatus,
  type SubmissionTarget,
  type ZoneType,
} from "@itafika/core";

import { reviewerEmail } from "./access.js";
import {
  appendTrackingEvent,
  hasPendingProviderTask,
  isUpdateKey,
  listChangeLog,
  listFreshness,
  listModes,
  listZones,
  searchZones,
  trackDelivery,
} from "./db.js";
import { bookDelivery } from "./delivery-service.js";
import { getTown, getTransporter, listDirectory } from "./directory-service.js";
import {
  exportReferenceData,
  referenceExportArchiveKey,
  writeReferenceExportSnapshot,
} from "./export-service.js";
import { closePriceReport, listEmptySearches, listPriceReports, reportPrice } from "./feedback-service.js";
import { runDailyMaintenance } from "./maintenance.js";
import {
  approveSubmission,
  createSubmission,
  getSubmissionDetails,
  listSubmissions,
  PlaceIdTaken,
  rejectSubmission,
  removeRate,
  type ReviewResult,
} from "./moderation.js";
import { findListedPrices, listNames } from "./names-service.js";
import { listOptions } from "./options-service.js";
import { safeUtcTimestampKey } from "./policy.js";
import { authenticateProvider, bearerToken } from "./provider-auth.js";
import {
  answerProviderBooking,
  appendProviderBookingEvent,
  getProviderBooking,
  listProviderBookings,
} from "./provider-service.js";
import { createQuotes, listPrices } from "./quote-service.js";
import {
  clampLimit,
  isQuoteId,
  isTrackingId,
  NOTE_MAX_LENGTH,
  parseShopHandoffUrl,
  parseShopOrderRef,
  parseOffset,
  parseText,
} from "./validation.js";

const SUBMISSION_TARGETS: readonly SubmissionTarget[] = ["rates", "zones", "providers", "modes"];
const SUBMISSION_OPERATIONS: readonly SubmissionOperation[] = ["create", "update"];
const SUBMISSION_STATUSES: readonly SubmissionStatus[] = ["pending", "approved", "rejected"];
const PROVIDER_BOOKING_STATUSES: readonly ProviderBookingStatus[] = ["pending", "accepted", "rejected", "expired"];
const COLLECTION_TYPES: readonly CollectionType[] = ["office_pickup", "door_delivery"];
const REPORT_REASONS: readonly PriceReportReason[] = ["wrong_price", "not_offered", "wrong_place"];
const SUBMISSION_SOURCE_MAX_LENGTH = 500;
const SUBMITTED_BY_MAX_LENGTH = 120;
const PACKAGE_TYPE_MAX_LENGTH = 60;

const json = (data: unknown, status = 200): Response => Response.json(data, { status });

const fail = (code: string, message: string, status: number): Response => json({ error: { code, message } }, status);

/** Thrown by the parsing helpers below and turned into a 400 by the main handler. */
class InvalidRequest extends Error {}

type Handler = () => Promise<Response>;

/** Runs the handler for the request's method, and answers HEAD, OPTIONS and 405 for all of them. */
async function route(method: string, handlers: { GET?: Handler; POST?: Handler }): Promise<Response> {
  if (method === "GET" && handlers.GET) return await handlers.GET();
  if (method === "POST" && handlers.POST) return await handlers.POST();
  if (method === "HEAD" && handlers.GET) return new Response(null, await handlers.GET());

  const allowed = [...(handlers.GET ? ["GET", "HEAD"] : []), ...(handlers.POST ? ["POST"] : []), "OPTIONS"];
  if (method === "OPTIONS") return new Response(null, { status: 204, headers: { allow: allowed.join(", ") } });
  const response = fail("method_not_allowed", `Method not allowed. Use ${allowed.join(" or ")}.`, 405);
  response.headers.set("allow", allowed.join(", "));
  return response;
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readBody(request: Request, options: { optional?: boolean } = {}): Promise<JsonObject> {
  const text = await request.text();
  if (options.optional && text.trim() === "") return {};
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new InvalidRequest("Request body must be valid JSON");
  }
  if (!isObject(body)) throw new InvalidRequest("Request body must be a JSON object");
  return body;
}

function requireText(value: unknown, field: string, maxLength: number): string {
  const text = parseText(value, maxLength);
  if (text === null) throw new InvalidRequest(`${field} must be a non-empty string up to ${maxLength} characters`);
  return text;
}

function readOptionalNote(body: JsonObject): string | undefined {
  return body.note === undefined ? undefined : requireText(body.note, "note", NOTE_MAX_LENGTH);
}

function requireOneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (!(allowed as readonly unknown[]).includes(value)) throw new InvalidRequest(`${field} must be one of ${allowed.join(", ")}`);
  return value as T;
}

/** Like requireOneOf, for a query parameter that may be left out or blank. */
function readFilter<T extends string>(url: URL, name: string, allowed: readonly T[]): T | undefined {
  const value = url.searchParams.get(name);
  return value ? requireOneOf(value, allowed, name) : undefined;
}

async function asProvider(
  request: Request,
  env: Env,
  handler: (account: ProviderAccount) => Promise<Response>,
): Promise<Response> {
  const account = await authenticateProvider(env.itafika, request);
  if (!account) return fail("unauthorized", "valid provider credentials are required", 401);
  return await handler(account);
}

function readQuoteRequest(body: JsonObject): QuoteRequest {
  const { origin_zone_id, package_weight_kg } = body;
  const destination_zone_id = body.destination_zone_id ?? undefined;
  const destination_town = body.destination_town ?? undefined;
  const package_type = body.package_type ?? undefined;
  const include_door_delivery = body.include_door_delivery ?? false;
  if (typeof origin_zone_id !== "string") throw new InvalidRequest("origin_zone_id is required");
  if ((destination_zone_id === undefined) === (destination_town === undefined)) {
    throw new InvalidRequest("send either destination_zone_id or destination_town");
  }
  if (typeof (destination_zone_id ?? destination_town) !== "string") {
    throw new InvalidRequest("destination_zone_id and destination_town must be text");
  }
  if (typeof package_weight_kg !== "number" || !Number.isFinite(package_weight_kg) || package_weight_kg <= 0) {
    throw new InvalidRequest("package_weight_kg must be a positive number");
  }
  if (typeof include_door_delivery !== "boolean") throw new InvalidRequest("include_door_delivery must be true or false");

  const quoteRequest: QuoteRequest = { origin_zone_id, package_weight_kg };
  if (destination_zone_id !== undefined) quoteRequest.destination_zone_id = destination_zone_id as string;
  else quoteRequest.destination_town = destination_town as string;
  if (package_type !== undefined) quoteRequest.package_type = requireText(package_type, "package_type", PACKAGE_TYPE_MAX_LENGTH);

  if (include_door_delivery) quoteRequest.include_door_delivery = true;
  return quoteRequest;
}

function quoteResponse(result: { ok: true; body: object } | { ok: false }): Response {
  return result.ok ? json(result.body) : fail("not_found", "A zone ID or the town is unknown", 404);
}

/** Stores references only. Customer contact details stay with the shop (ADR 0025). */
async function handleCreateDelivery(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request);
  if (!isQuoteId(body.quote_id)) throw new InvalidRequest("quote_id must be a valid quote identifier");

  const shop_order_ref = parseShopOrderRef(body.shop_order_ref);
  if (shop_order_ref === null) throw new InvalidRequest("shop_order_ref is required");

  const booking: DeliveryRequest = { quote_id: body.quote_id, shop_order_ref };
  if (body.shop_handoff_url !== undefined && body.shop_handoff_url !== null) {
    const url = parseShopHandoffUrl(body.shop_handoff_url);
    if (url === null) throw new InvalidRequest("shop_handoff_url must be a valid http or https URL");
    booking.shop_handoff_url = url;
  }

  if (body.collection_zone_id !== undefined && body.collection_zone_id !== null) {
    booking.collection_zone_id = requireText(body.collection_zone_id, "collection_zone_id", 200);
  }

  const result = await bookDelivery(env, booking);
  if (result.ok) return json(result.delivery, 201);
  switch (result.reason) {
    case "not_found":
      return fail("not_found", "The quote_id is unknown, expired, or already booked", 404);
    case "unknown_collection_point":
      throw new InvalidRequest("collection_zone_id must be one of the quote's collection_points");
    case "provider_unavailable":
      return fail("provider_unavailable", "The transporter's system did not take the booking. Try again.", 502);
  }
}

async function handleCreateTrackingEvent(request: Request, env: Env, trackingId: string): Promise<Response> {
  const key = bearerToken(request);
  if (key === null || !(await isUpdateKey(env.itafika, trackingId, key))) {
    return fail("unauthorized", "send the update_key from the booking as a bearer token", 401);
  }

  const body = await readBody(request);
  if (!isTrackingStatus(body.status)) throw new InvalidRequest("status must be a tracking status");
  const note = readOptionalNote(body);

  // The shop must not answer a booking on the provider's behalf.
  if (await hasPendingProviderTask(env.itafika, trackingId)) {
    return fail("invalid_task_state", "the provider has not answered this booking yet", 409);
  }

  const result = await appendTrackingEvent(env.itafika, trackingId, { status: body.status, note }, new Date().toISOString(), "manual");
  if (result === "not_found") return fail("not_found", "Unknown tracking ID", 404);
  if (result === "invalid_transition") return invalidTransition();
  return json(result, 201);
}

const invalidTransition = (): Response =>
  fail("invalid_status_transition", "the delivery cannot move from its current status to this one", 409);

function readSubmission(body: JsonObject): Omit<SubmissionCreateRequest, "submitted_by"> {
  const target = requireOneOf(body.target, SUBMISSION_TARGETS, "target");
  const operation = requireOneOf(body.operation, SUBMISSION_OPERATIONS, "operation");
  if (!isObject(body.payload)) throw new InvalidRequest("payload must be an object");
  const source = requireText(body.source, "source", SUBMISSION_SOURCE_MAX_LENGTH);
  return { target, operation, payload: body.payload, source };
}

async function saveSubmission(env: Env, input: SubmissionCreateRequest): Promise<Response> {
  try {
    const submission = await createSubmission(env.itafika, input, new Date().toISOString());
    if (!submission) throw new InvalidRequest("payload is not valid for the given target");
    return json(submission, 201);
  } catch (error) {
    if (error instanceof PlaceIdTaken) return fail("id_taken", "another place already uses this id", 409);
    throw error;
  }
}

/** Cloudflare sets this header itself, so a sender cannot fake it. It is missing only in local runs. */
async function isOverLimit(request: Request, limiter: RateLimit): Promise<boolean> {
  const address = request.headers.get("cf-connecting-ip");
  return address !== null && !(await limiter.limit({ key: address })).success;
}

/** Prices are free to look up, but the list is not free to copy (ADR 0030). */
async function asPriceLookup(request: Request, env: Env, handler: Handler): Promise<Response> {
  if (await isOverLimit(request, env.price_limit)) return fail("rate_limited", "too many price lookups, try again in a minute", 429);
  return await handler();
}

async function handleCreateSubmission(request: Request, env: Env): Promise<Response> {
  if (await isOverLimit(request, env.submission_limit)) return fail("rate_limited", "too many submissions, try again in a minute", 429);
  const body = await readBody(request);
  const submission = readSubmission(body);
  const submitted_by = requireText(body.submitted_by, "submitted_by", SUBMITTED_BY_MAX_LENGTH);
  return await saveSubmission(env, { ...submission, submitted_by });
}

async function handleProviderSubmission(request: Request, env: Env, account: ProviderAccount): Promise<Response> {
  const submission = readSubmission(await readBody(request));
  if (submission.target !== "rates") throw new InvalidRequest("provider submissions are limited to rates");
  if (submission.payload.provider_id !== account.provider_id) {
    return fail("forbidden", "provider cannot submit another provider's data", 403);
  }
  return await saveSubmission(env, { ...submission, submitted_by: account.display_name });
}

function readRateRemoval(body: JsonObject): RateRemovalRequest {
  const { rate } = body;
  if (!isObject(rate)) throw new InvalidRequest("rate must be the price to remove, as /review/data lists it");
  const { max_weight_kg } = rate;
  // Sent as null for a price with no limit, so a forgotten field can't remove the wrong price.
  if (max_weight_kg !== null && !(typeof max_weight_kg === "number" && max_weight_kg > 0)) {
    throw new InvalidRequest("max_weight_kg must be a positive number, or null for a price with no limit");
  }
  for (const field of ["provider_id", "origin_zone_id", "destination_zone_id"]) requireText(rate[field], field, 200);
  requireOneOf(rate.collection_type, COLLECTION_TYPES, "collection_type");
  return { rate, note: requireText(body.note, "note", NOTE_MAX_LENGTH) };
}

function reviewResponse(result: ReviewResult): Response {
  if (result.ok) return json(result.submission);
  switch (result.reason) {
    case "not_found":
      return fail("not_found", "Unknown submission", 404);
    case "already_reviewed":
      return fail("already_reviewed", "submission is not pending", 409);
    case "row_exists":
      return fail("row_exists", "submission target already exists", 409);
    case "row_changed":
      return fail("row_changed", "The listing changed. Review the latest details before approving again.", 409);
    case "row_missing":
      return fail("row_missing", "submission target does not exist", 404);
    case "invalid_payload":
      return fail("invalid_request", "submission payload is not applicable", 400);
  }
}

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  const { method } = request;
  const db = env.itafika;
  const query = (name: string) => url.searchParams.get(name) || undefined;
  const limit = clampLimit(url.searchParams.get("limit"));
  const offset = parseOffset(url.searchParams.get("offset"));

  switch (url.pathname) {
    case "/v1/zones":
      return await route(method, {
        GET: async () =>
          json({
            zones: await listZones(db, { type: query("type") as ZoneType | undefined, town: query("town"), county: query("county") }, limit, offset),
          }),
      });
    case "/v1/zones/search":
      return await route(method, {
        GET: async () => {
          const q = query("q")?.trim();
          if (!q) throw new InvalidRequest("query parameter q is required");
          return json({ zones: await searchZones(db, q, limit, offset) });
        },
      });
    case "/v1/freshness":
      return await route(method, { GET: async () => json({ freshness: await listFreshness(db) }) });
    case "/v1/modes":
      return await route(method, { GET: async () => json({ modes: await listModes(db) }) });
    case "/v1/names":
      return await route(method, { GET: async () => json(await listNames(db)) });
    case "/v1/directory":
      return await route(method, { GET: async () => json(await listDirectory(db)) });
    case "/v1/listed-price":
      return await route(method, {
        GET: () =>
          asPriceLookup(request, env, async () => {
            const [provider, origin, destination] = [query("provider_id"), query("origin_zone_id"), query("destination_zone_id")];
            if (!provider || !origin || !destination) {
              throw new InvalidRequest("provider_id, origin_zone_id and destination_zone_id are required");
            }
            return json({ prices: await findListedPrices(db, provider, origin, destination) });
          }),
      });
    case "/v1/options":
      return await route(method, {
        GET: () =>
          asPriceLookup(request, env, async () => {
            const originZoneId = query("origin_zone_id");
            const destinationTown = query("destination_town");
            if (!originZoneId || !destinationTown) throw new InvalidRequest("origin_zone_id and destination_town are required");
            return json(await listOptions(env, originZoneId, destinationTown, query("mode")));
          }),
      });
    case "/v1/quotes":
      return await route(method, {
        POST: () => asPriceLookup(request, env, async () => quoteResponse(await createQuotes(env, readQuoteRequest(await readBody(request))))),
      });
    case "/v1/prices":
      return await route(method, {
        GET: () =>
          asPriceLookup(request, env, async () => {
            const door = query("include_door_delivery");
            const prices = await listPrices(
              env,
              readQuoteRequest({
                origin_zone_id: query("origin_zone_id"),
                destination_town: query("destination_town"),
                package_weight_kg: Number(query("package_weight_kg")),
                include_door_delivery: door === "true" || (door === "false" ? false : door),
              }),
            );
            return quoteResponse(prices);
          }),
      });
    case "/v1/deliveries":
      return await route(method, { POST: () => handleCreateDelivery(request, env) });
    case "/v1/submissions":
      return await route(method, { POST: () => handleCreateSubmission(request, env) });
    case "/v1/provider/me":
      return await route(method, { GET: () => asProvider(request, env, async (account) => json({ account })) });
    case "/v1/provider/submissions":
      return await route(method, {
        POST: () => asProvider(request, env, (account) => handleProviderSubmission(request, env, account)),
      });
    case "/v1/provider/bookings":
      return await route(method, {
        GET: () =>
          asProvider(request, env, async (account) => {
            const status = readFilter(url, "status", PROVIDER_BOOKING_STATUSES);
            return json({ bookings: await listProviderBookings(db, account.provider_id, status, limit) });
          }),
      });
  }

  const [, , collection, id, action, extra] = url.pathname.split("/").map(decodeURIComponent);
  if (collection === "directory" && id && action && extra === undefined) return await handleDirectory(method, db, id, action);
  if (collection === "quotes" && id && action === "reports" && extra === undefined) {
    return await route(method, { POST: () => handlePriceReport(request, env, id) });
  }
  if (collection === "deliveries" && id && extra === undefined) return await handleDelivery(request, env, id, action);

  const booking = url.pathname.match(/^\/v1\/provider\/bookings\/([^/]+)(?:\/(accept|reject|events))?$/);
  if (booking) return await handleProviderBooking(request, env, decodeURIComponent(booking[1]!), booking[2]);

  return fail("not_found", "Unknown API path", 404);
}

async function handleDirectory(method: string, db: D1Database, list: string, name: string): Promise<Response> {
  const find = list === "towns" ? getTown : list === "transporters" ? getTransporter : null;
  if (!find) return fail("not_found", "Unknown API path", 404);
  return await route(method, {
    GET: async () => {
      const details = await find(db, name);
      return details ? json(details) : fail("not_found", `Unknown ${list === "towns" ? "town" : "transporter"}`, 404);
    },
  });
}

async function handlePriceReport(request: Request, env: Env, quoteId: string): Promise<Response> {
  if (await isOverLimit(request, env.submission_limit)) return fail("rate_limited", "too many reports, try again in a minute", 429);
  const reason = requireOneOf((await readBody(request)).reason, REPORT_REASONS, "reason");
  const found = isQuoteId(quoteId) && (await reportPrice(env.itafika, quoteId, reason, new Date().toISOString()));
  return found ? new Response(null, { status: 204 }) : fail("not_found", "Unknown quote", 404);
}

/**
 * The private review page and its actions (ADR 0029). Everything here is under /review, so one
 * Cloudflare Access rule covers it, and nothing runs until the reviewer's token is checked.
 */
async function handleReview(request: Request, env: Env, url: URL): Promise<Response> {
  const reviewer = await reviewerEmail(request, env);
  if (!reviewer) return fail("unauthorized", "sign in through Cloudflare Access to review suggestions", 401);
  // The browser sends the Access cookie by itself, so another site must not be able to post here.
  if (request.method === "POST" && request.headers.get("origin") !== url.origin) {
    return fail("forbidden", "reviews can only be sent from the review page", 403);
  }

  const [, , collection, id, action, extra] = url.pathname.split("/").map(decodeURIComponent);
  const response = !collection
    ? await route(request.method, {
        // A new request, so a browser cannot be answered with "not modified" from an older page.
        GET: async () => new Response((await env.ASSETS.fetch(new URL("/", url))).body, { headers: { "content-type": "text/html; charset=utf-8" } }),
      })
    : extra !== undefined
      ? fail("not_found", "Unknown review path", 404)
      : await handleReviewData(request, env, url, reviewer, collection, id, action);
  response.headers.set("cache-control", "no-store");
  response.headers.set("content-security-policy", "frame-ancestors 'none'");
  return response;
}

async function handleReviewData(
  request: Request,
  env: Env,
  url: URL,
  reviewer: string,
  collection: string,
  id: string | undefined,
  action: string | undefined,
): Promise<Response> {
  const db = env.itafika;
  const { method } = request;
  const now = new Date().toISOString();
  const limit = clampLimit(url.searchParams.get("limit"));

  if (collection === "change-log" && !id) {
    return await route(method, {
      GET: async () => {
        const target = readFilter(url, "target", SUBMISSION_TARGETS);
        return json({ changes: await listChangeLog(db, { target, row_key: url.searchParams.get("row_key") || undefined, limit }) });
      },
    });
  }
  if (collection === "data" && !id) {
    return await route(method, { GET: async () => json(await exportReferenceData(db, now)) });
  }
  if (collection === "rates" && id === "remove" && !action) {
    return await route(method, {
      POST: async () => {
        const result = await removeRate(db, readRateRemoval(await readBody(request)), reviewer, now);
        if (result.ok) return json({ removed: result.removed });
        return result.reason === "not_found"
          ? fail("not_found", "This price is not listed", 404)
          : fail("rate_changed", "This price has changed since you opened it, so it was not removed. Check the new one.", 409);
      },
    });
  }
  if (collection === "empty-searches" && !id) {
    return await route(method, { GET: async () => json({ searches: await listEmptySearches(db, limit) }) });
  }
  if (collection === "reports" && !id) {
    return await route(method, { GET: async () => json({ reports: await listPriceReports(db, limit) }) });
  }
  if (collection === "reports" && action === "close") {
    return await route(method, {
      POST: async () =>
        (await closePriceReport(db, Number(id), reviewer, now)) ? new Response(null, { status: 204 }) : fail("not_found", "Unknown report", 404),
    });
  }
  if (collection !== "submissions") return fail("not_found", "Unknown review path", 404);
  if (!id) {
    return await route(method, {
      GET: async () => {
        const status = readFilter(url, "status", SUBMISSION_STATUSES);
        const target = readFilter(url, "target", SUBMISSION_TARGETS);
        return json({ submissions: await listSubmissions(db, status, target, limit) });
      },
    });
  }
  switch (action) {
    case undefined:
      return await route(method, {
        GET: async () => {
          const detail = await getSubmissionDetails(db, id);
          return detail ? json(detail) : fail("not_found", "Unknown submission", 404);
        },
      });
    case "approve":
      return await route(method, {
        POST: async () => {
          const body = await readBody(request, { optional: true });
          const expected = body.current_row;
          if (expected != null && !isObject(expected)) throw new InvalidRequest("current_row must be an object");
          return reviewResponse(await approveSubmission(db, id, reviewer, readOptionalNote(body) ?? null, now, expected));
        },
      });
    case "reject":
      return await route(method, {
        POST: async () => {
          const note = requireText((await readBody(request)).note, "note", NOTE_MAX_LENGTH);
          return reviewResponse(await rejectSubmission(db, id, reviewer, note, now));
        },
      });
    default:
      return fail("not_found", "Unknown review path", 404);
  }
}

async function handleDelivery(request: Request, env: Env, trackingId: string, action: string | undefined): Promise<Response> {
  const requireTrackingId = () => {
    if (!isTrackingId(trackingId)) throw new InvalidRequest("tracking_id must be a valid tracking identifier");
  };
  if (action === "track") {
    return await route(request.method, {
      GET: async () => {
        requireTrackingId();
        const result = await trackDelivery(env.itafika, trackingId);
        return result ? json(result) : fail("not_found", "Unknown tracking ID", 404);
      },
    });
  }
  if (action === "events") {
    return await route(request.method, {
      POST: async () => {
        requireTrackingId();
        return await handleCreateTrackingEvent(request, env, trackingId);
      },
    });
  }
  return fail("not_found", "Unknown API path", 404);
}

async function handleProviderBooking(request: Request, env: Env, id: string, action: string | undefined): Promise<Response> {
  const db = env.itafika;
  const now = new Date().toISOString();

  if (action === undefined) {
    return await route(request.method, {
      GET: () =>
        asProvider(request, env, async (account) => {
          const booking = await getProviderBooking(db, account.provider_id, id);
          return booking ? json(booking) : fail("not_found", "Unknown booking", 404);
        }),
    });
  }

  return await route(request.method, {
    POST: () =>
      asProvider(request, env, async (account) => {
        if (action === "events") {
          const body = await readBody(request);
          if (!isPhysicalTrackingStatus(body.status)) throw new InvalidRequest("status must be a physical tracking status");
          const result = await appendProviderBookingEvent(db, account.provider_id, id, now, body.status, readOptionalNote(body));
          if (result.ok) return json(result.booking);
          if (result.reason === "not_found") return fail("not_found", "Unknown booking", 404);
          if (result.reason === "invalid_task_state") return fail("invalid_task_state", "booking must be accepted first", 409);
          return invalidTransition();
        }

        const answer =
          action === "accept"
            ? ({ status: "accepted", accountId: account.id, now } as const)
            : ({
                status: "rejected",
                accountId: account.id,
                now,
                note: requireText((await readBody(request)).note, "note", NOTE_MAX_LENGTH),
              } as const);
        const result = await answerProviderBooking(db, account.provider_id, id, answer);
        if (result.ok) return json(result.booking);
        if (result.reason === "not_found") return fail("not_found", "Unknown booking", 404);
        return fail("invalid_task_state", "booking has already been answered or has expired", 409);
      }),
  });
}

/**
 * People use the public website, which forwards its contribution pages to this Worker. Someone
 * who opens those pages at the Worker's own address is sent there. Local development uses http,
 * and stays where it is.
 */
function publicSiteRedirect(url: URL, env: Env): Response | null {
  if (!env.PUBLIC_SITE_URL || url.protocol !== "https:") return null;
  const site = new URL(env.PUBLIC_SITE_URL);
  // Preview builds of the website are subdomains of it.
  if (url.hostname === site.hostname || url.hostname.endsWith(`.${site.hostname}`)) return null;
  return Response.redirect(`${site.origin}${url.pathname}${url.search}`, 302);
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const isUnder = (path: string) => url.pathname === path || url.pathname.startsWith(`${path}/`);

    try {
      if (isUnder("/review")) return await handleReview(request, env, url);
      if (!isUnder("/v1")) return publicSiteRedirect(url, env) ?? (await env.ASSETS.fetch(request));
      return await handleApi(request, env, url);
    } catch (error) {
      if (error instanceof InvalidRequest) return fail("invalid_request", error.message, 400);
      if (error instanceof URIError) return fail("invalid_request", "The path is not correctly encoded", 400);
      console.error(`${request.method} ${url.pathname} failed`, error);
      return fail("internal_error", "Unexpected error", 500);
    }
  },

  async scheduled(controller, env): Promise<void> {
    const generatedAt = new Date(controller.scheduledTime).toISOString();
    try {
      const snapshot = await exportReferenceData(env.itafika, generatedAt);
      await writeReferenceExportSnapshot(env.reference_exports, snapshot, referenceExportArchiveKey(safeUtcTimestampKey(generatedAt)));
    } finally {
      // Private data must still be cleaned up on a day the export fails.
      await runDailyMaintenance(env.itafika, generatedAt);
    }
  },
} satisfies ExportedHandler<Env>;
