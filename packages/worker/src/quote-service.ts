import type { Quote, QuoteRequest } from "@itafika/core";
import { aggregateQuotes } from "@itafika/adapters";

import { recordEmptySearch } from "./feedback-service.js";
import { findRoute, loadRoute, persistQuotes } from "./db.js";
import { createQuoteId, quoteExpiresAt } from "./policy.js";
import { adapterFor, LIVE_ADAPTERS } from "./providers.js";

/**
 * A persisted quote keeps its originating provider_id alongside the public Quote.
 * provider_id is internal — booking uses it to rebuild the adapter, but it is never
 * returned in the quote response.
 */
export interface PersistableQuote {
  quote: Quote;
  provider_id: string;
}

export type QuotesBody = Pick<QuoteRequest, "origin_zone_id" | "destination_zone_id"> & {
  destination_town: string;
  quotes: Quote[];
};

/** Every option into the customer's town (ADR 0035). */
export async function createQuotes(
  env: Env,
  request: QuoteRequest,
  registry = LIVE_ADAPTERS,
): Promise<{ ok: true; body: QuotesBody } | { ok: false; code: "not_found" }> {
  const db = env.itafika;
  const { origin_zone_id, destination_zone_id } = request;
  const { originExists, destinationTown } = await findRoute(db, request);
  if (!originExists || destinationTown === null) return { ok: false, code: "not_found" };

  const route = {
    origin_zone_id,
    ...(destination_zone_id !== undefined && { destination_zone_id }),
    destination_town: destinationTown,
  };
  if (origin_zone_id === destination_zone_id) return { ok: true, body: { ...route, quotes: [] } };

  const { providers, rates, zones } = await loadRoute(db, origin_zone_id, destinationTown);
  const adapters = providers.map((provider) => adapterFor({ provider, rates, zones, env }, registry));
  const options = await aggregateQuotes(adapters, { ...request, ...route });

  const now = new Date().toISOString();
  const persistable = options.map(({ provider_id, ...option }): PersistableQuote => ({
    quote: { quote_id: createQuoteId(), ...option },
    provider_id,
  }));
  await persistQuotes(db, persistable, request, now, quoteExpiresAt(now));
  if (options.length === 0) {
    const fromTown = zones.find(({ id }) => id === origin_zone_id)!.town;
    await recordEmptySearch(db, { fromTown, toTown: destinationTown, rates, weightKg: request.package_weight_kg, now });
  }

  return { ok: true, body: { ...route, quotes: persistable.map(({ quote }) => quote) } };
}
