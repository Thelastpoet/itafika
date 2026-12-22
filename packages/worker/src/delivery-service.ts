import type { CollectionPoint, Delivery, DeliveryRequest, Provider } from "@itafika/core";

import { getBookableQuote, hasActiveProviderAccount, recordDeliveryBooking, type QuoteRow } from "./db.js";
import { addHours, createProviderBookingTaskId, createTrackingId, createUpdateKey, PROVIDER_TASK_TTL_HOURS } from "./policy.js";
import { adapterFor, LIVE_ADAPTERS, type AdapterRegistry } from "./providers.js";

/** Books with a provider that has no portal account, and returns that provider's reference. */
async function bookWithAdapter(
  env: Env,
  registry: AdapterRegistry,
  quoteRow: QuoteRow,
  providerId: string,
  request: DeliveryRequest,
): Promise<string> {
  const provider: Provider = { id: providerId, name: quoteRow.provider_name, type: quoteRow.provider_type };
  if (quoteRow.reliability_score !== null) provider.reliability_score = quoteRow.reliability_score;

  const booking = await adapterFor({ provider, rates: [], zones: [], env }, registry).book({
    quote_id: request.quote_id,
    origin_zone_id: quoteRow.origin_zone_id,
    destination_zone_id: quoteRow.collection_point_zone_id ?? quoteRow.destination_zone_id,
    shop_order_ref: request.shop_order_ref,
    shop_handoff_url: request.shop_handoff_url,
  });
  return booking.provider_ref;
}

/** The quote with the customer's choice of place, or null if the quote doesn't offer that place (ADR 0035). */
function withCollectionPoint(quoteRow: QuoteRow, zoneId: string): QuoteRow | null {
  if (zoneId === quoteRow.collection_point_zone_id) return quoteRow;
  const points = JSON.parse(quoteRow.collection_points ?? "[]") as CollectionPoint[];
  const point = points.find(({ zone_id }) => zone_id === zoneId);
  if (!point) return null;
  return {
    ...quoteRow,
    collection_point_zone_id: point.zone_id,
    collection_point_name: point.name,
    collection_point_town: point.town ?? null,
  };
}

export type BookingOutcome =
  | { ok: true; delivery: Delivery }
  | { ok: false; reason: "not_found" | "unknown_collection_point" | "provider_unavailable" };

export async function bookDelivery(env: Env, request: DeliveryRequest, registry = LIVE_ADAPTERS): Promise<BookingOutcome> {
  const db = env.itafika;
  const now = new Date().toISOString();
  const found = await getBookableQuote(db, request.quote_id, now);
  if (!found || found.provider_id === null) return { ok: false, reason: "not_found" };

  const quoteRow = request.collection_zone_id === undefined ? found : withCollectionPoint(found, request.collection_zone_id);
  if (!quoteRow) return { ok: false, reason: "unknown_collection_point" };

  const providerId = found.provider_id;
  let handoff: Parameters<typeof recordDeliveryBooking>[1]["handoff"];
  if (await hasActiveProviderAccount(db, providerId)) {
    handoff = { task: { id: createProviderBookingTaskId(), providerId, expiresAt: addHours(now, PROVIDER_TASK_TTL_HOURS) } };
  } else {
    try {
      handoff = { providerRef: await bookWithAdapter(env, registry, quoteRow, providerId, request) };
    } catch (error) {
      console.error(`booking failed for provider ${providerId}`, error);
      return { ok: false, reason: "provider_unavailable" };
    }
  }

  const delivery = await recordDeliveryBooking(db, {
    trackingId: createTrackingId(),
    updateKey: createUpdateKey(),
    quoteRow,
    request,
    now,
    handoff,
  });
  return delivery ? { ok: true, delivery } : { ok: false, reason: "not_found" };
}
