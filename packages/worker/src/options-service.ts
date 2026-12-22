import type { DeliveryOption, ProviderType } from "@itafika/core";
import { aggregateCoverage } from "@itafika/adapters";

import { findRoute, loadRoute } from "./db.js";
import { adapterFor, LIVE_ADAPTERS } from "./providers.js";

export interface OptionsResult {
  origin_zone_id: string;
  destination_town: string;
  options: DeliveryOption[];
}

/**
 * The discovery surface (ADR 0017): which providers serve the shop's origin into the
 * customer's town, in which mode, collected where, from how much. Navigation only —
 * the bookable price comes from POST /v1/quotes. Returns an empty list for an unknown
 * town or a route nobody serves; `provider_id` is never exposed.
 */
export async function listOptions(
  env: Env,
  originZoneId: string,
  destinationTown: string,
  mode?: ProviderType,
  registry = LIVE_ADAPTERS,
): Promise<OptionsResult> {
  const db = env.itafika;
  const { destinationTown: town } = await findRoute(db, { origin_zone_id: originZoneId, destination_town: destinationTown });
  if (town === null) return { origin_zone_id: originZoneId, destination_town: destinationTown, options: [] };

  const { zones, rates, providers } = await loadRoute(db, originZoneId, town);

  const adapters = providers
    .filter((provider) => mode === undefined || provider.type === mode)
    .map((provider) => adapterFor({ provider, rates, zones, env }, registry));

  const aggregated = await aggregateCoverage(adapters, {
    origin_zone_id: originZoneId,
    destination_town: town,
  });

  const options: DeliveryOption[] = aggregated.map((entry) => {
    const option: DeliveryOption = {
      provider_name: entry.provider_name,
      provider_type: entry.provider_type,
      collection_type: entry.collection_type,
      collection_points: entry.collection_points,
    };
    if (entry.reliability_score !== undefined) option.reliability_score = entry.reliability_score;
    if (entry.from_cost_kes !== undefined) option.from_cost_kes = entry.from_cost_kes;
    return option;
  });

  return { origin_zone_id: originZoneId, destination_town: town, options };
}
