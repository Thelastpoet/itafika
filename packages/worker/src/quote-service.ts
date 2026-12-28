import type { Quote, QuoteOption, QuoteRequest, Rate, Zone } from "@itafika/core";
import { aggregateQuotes, type AggregatedQuote } from "@itafika/adapters";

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

type NotFound = { ok: false; code: "not_found" };

interface Found {
  ok: true;
  route: Omit<QuotesBody, "quotes">;
  options: AggregatedQuote[];
  rates: Rate[];
  zones: Zone[];
}

/** Every option into the customer's town (ADR 0035). Saves nothing. */
async function findOptions(env: Env, request: QuoteRequest, registry: typeof LIVE_ADAPTERS): Promise<Found | NotFound> {
  const db = env.itafika;
  const { origin_zone_id, destination_zone_id } = request;
  const { originExists, destinationTown } = await findRoute(db, request);
  if (!originExists || destinationTown === null) return { ok: false, code: "not_found" };

  const route = {
    origin_zone_id,
    ...(destination_zone_id !== undefined && { destination_zone_id }),
    destination_town: destinationTown,
  };
  if (origin_zone_id === destination_zone_id) return { ok: true, route, options: [], rates: [], zones: [] };

  const { providers, rates, zones } = await loadRoute(db, origin_zone_id, destinationTown);
  const adapters = providers.map((provider) => adapterFor({ provider, rates, zones, env }, registry));
  return { ok: true, route, options: await aggregateQuotes(adapters, { ...request, ...route }), rates, zones };
}

/** The same options for a page that only shows prices, so nothing is saved or counted (ADR 0046). */
export async function listPrices(
  env: Env,
  request: QuoteRequest,
  registry = LIVE_ADAPTERS,
): Promise<{ ok: true; body: { origin_zone_id: string; destination_town: string; prices: QuoteOption[] } } | NotFound> {
  const found = await findOptions(env, request, registry);
  if (!found.ok) return found;
  const { origin_zone_id, destination_town } = found.route;
  return { ok: true, body: { origin_zone_id, destination_town, prices: found.options.map(({ provider_id: _, ...price }) => price) } };
}

/** The options as quotes that can be booked. */
export async function createQuotes(
  env: Env,
  request: QuoteRequest,
  registry = LIVE_ADAPTERS,
): Promise<{ ok: true; body: QuotesBody } | NotFound> {
  const db = env.itafika;
  const found = await findOptions(env, request, registry);
  if (!found.ok) return found;
  const { route, options, rates, zones } = found;

  const now = new Date().toISOString();
  const persistable = options.map(({ provider_id, ...option }): PersistableQuote => ({
    quote: { quote_id: createQuoteId(), ...option },
    provider_id,
  }));
  await persistQuotes(db, persistable, request, now, quoteExpiresAt(now));
  const fromTown = zones.find(({ id }) => id === route.origin_zone_id)?.town;
  if (options.length === 0 && fromTown !== undefined) {
    await recordEmptySearch(db, { fromTown, toTown: route.destination_town, rates, weightKg: request.package_weight_kg, now });
  }

  return { ok: true, body: { ...route, quotes: persistable.map(({ quote }) => quote) } };
}
