import type { CoverageQuery, LogisticsProviderInterface } from "./types.js";
import type { CollectionPoint, CollectionType, ProviderType, QuoteOption, QuoteRequest } from "@itafika/core";

/**
 * A quote option enriched with the id of the provider whose adapter produced it.
 * `provider_id` is internal: the reference Worker persists it so booking can rebuild
 * the originating adapter, but it is never part of the public quote response.
 */
export type AggregatedQuote = QuoteOption & { provider_id: string };

/**
 * Asks every provider at the same time. One provider failing must not hide the others,
 * so its error is logged and it contributes nothing.
 */
async function askEach<T>(
  providers: readonly LogisticsProviderInterface[],
  question: string,
  ask: (provider: LogisticsProviderInterface) => Promise<T[]>,
): Promise<T[]> {
  const ids = new Set<string>();
  for (const { info } of providers) {
    if (ids.has(info.id)) throw new Error(`duplicate provider adapter: ${info.id}`);
    ids.add(info.id);
  }

  const answers = await Promise.all(
    providers.map(async (provider) => {
      try {
        return await ask(provider);
      } catch (error) {
        console.error(`${question} failed for provider ${provider.info.id}`, error);
        return [];
      }
    }),
  );
  return answers.flat();
}

export async function aggregateQuotes(
  providers: readonly LogisticsProviderInterface[],
  request: QuoteRequest,
): Promise<AggregatedQuote[]> {
  const options = await askEach(providers, "quote", async (provider) => {
    const quote = await provider.quote(request);
    if (quote === null) return [];

    const option: AggregatedQuote = {
      provider_id: provider.info.id,
      provider_type: provider.info.type,
      provider_name: provider.info.name,
      estimated_cost_kes: quote.estimated_cost_kes,
      estimated_time: quote.estimated_time,
      collection_type: quote.collection_type,
    };
    const reliability = quote.reliability_score ?? provider.info.reliability_score;
    if (reliability !== undefined) option.reliability_score = reliability;
    if (quote.drop_off_point !== undefined) option.drop_off_point = quote.drop_off_point;
    if (quote.collection_point !== undefined) option.collection_point = quote.collection_point;
    return [option];
  });

  options.sort(
    (a, b) =>
      a.estimated_cost_kes - b.estimated_cost_kes ||
      (b.reliability_score ?? 0) - (a.reliability_score ?? 0),
  );

  return options;
}

/**
 * A discovery option enriched with the originating provider. `provider_id` is
 * internal (not exposed by /v1/options).
 */
export interface AggregatedCoverage {
  provider_id: string;
  provider_type: ProviderType;
  provider_name: string;
  reliability_score?: number;
  collection_type: CollectionType;
  collection_points: CollectionPoint[];
  from_cost_kes?: number;
}

/**
 * Asks every adapter that implements `coverage()` what it serves into the town
 * (ADR 0017). Adapters without it simply don't appear. Sorted cheapest-first, then
 * most reliable — the same default ranking as quotes; entries without a from-cost
 * sort last.
 */
export async function aggregateCoverage(
  providers: readonly LogisticsProviderInterface[],
  query: CoverageQuery,
): Promise<AggregatedCoverage[]> {
  const options = await askEach(providers, "coverage", async (provider) => {
    const entries = (await provider.coverage?.(query)) ?? [];
    return entries
      .filter((entry) => entry.collection_points.length > 0)
      .map((entry) => {
        const option: AggregatedCoverage = {
          provider_id: provider.info.id,
          provider_type: provider.info.type,
          provider_name: provider.info.name,
          collection_type: entry.collection_type,
          collection_points: entry.collection_points,
        };
        if (provider.info.reliability_score !== undefined) option.reliability_score = provider.info.reliability_score;
        if (entry.from_cost_kes !== undefined) option.from_cost_kes = entry.from_cost_kes;
        return option;
      });
  });

  options.sort(
    (a, b) =>
      (a.from_cost_kes ?? Number.MAX_SAFE_INTEGER) - (b.from_cost_kes ?? Number.MAX_SAFE_INTEGER) ||
      (b.reliability_score ?? 0) - (a.reliability_score ?? 0),
  );
  return options;
}
