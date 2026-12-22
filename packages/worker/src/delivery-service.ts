import type { Delivery, DeliveryRequest, Provider } from "@itafika/core";
import { StaticRateAdapter } from "@itafika/adapters";

import { getBookableQuote, hasActiveProviderAccount, recordDeliveryBooking, type QuoteRow } from "./db.js";
import { addHours, createProviderBookingTaskId, createTrackingId, createUpdateKey, PROVIDER_TASK_TTL_HOURS } from "./policy.js";

/** Books with a provider that has no portal account, and returns that provider's reference. */
async function bookWithAdapter(quoteRow: QuoteRow, providerId: string, request: DeliveryRequest): Promise<string> {
  const provider: Provider = { id: providerId, name: quoteRow.provider_name, type: quoteRow.provider_type };
  if (quoteRow.reliability_score !== null) provider.reliability_score = quoteRow.reliability_score;

  const booking = await new StaticRateAdapter({ provider, rates: [] }).book({
    quote_id: request.quote_id,
    origin_zone_id: quoteRow.origin_zone_id,
    destination_zone_id: quoteRow.destination_zone_id,
    shop_order_ref: request.shop_order_ref,
    shop_handoff_url: request.shop_handoff_url,
  });
  return booking.provider_ref;
}

export async function bookDelivery(db: D1Database, request: DeliveryRequest): Promise<Delivery | null> {
  const now = new Date().toISOString();
  const quoteRow = await getBookableQuote(db, request.quote_id, now);
  if (!quoteRow || quoteRow.provider_id === null) return null;

  const providerId = quoteRow.provider_id;
  const handoff = (await hasActiveProviderAccount(db, providerId))
    ? { task: { id: createProviderBookingTaskId(), providerId, expiresAt: addHours(now, PROVIDER_TASK_TTL_HOURS) } }
    : { providerRef: await bookWithAdapter(quoteRow, providerId, request) };

  return await recordDeliveryBooking(db, { trackingId: createTrackingId(), updateKey: createUpdateKey(), quoteRow, request, now, handoff });
}
