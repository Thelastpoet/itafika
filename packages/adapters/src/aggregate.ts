import type { CoverageQuery, LogisticsProviderInterface, ProviderQuote } from "./types.js";
import { packageTypeId } from "@itafika/core";
import type { CollectionPoint, CollectionType, ProviderType, QuoteOption, QuoteRequest } from "@itafika/core";

/** A shop's checkout is waiting, so a slow provider is left out instead of holding up the rest. */
export const ANSWER_TIMEOUT_MS = 5000;

async function withTimeout<T>(answer: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer within ${ms} ms`)), ms);
  });
  try {
    return await Promise.race([answer, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A quote option enriched with the id of the provider whose adapter produced it.
 * `provider_id` is internal: the reference Worker persists it so booking can rebuild
 * the originating adapter, but it is never part of the public quote response.
 */
export type AggregatedQuote = QuoteOption & { provider_id: string };

/**
 * Asks every provider at the same time. One provider failing or not answering must not hide
 * the others, so its error is logged and it contributes nothing.
 */
async function askEach<T>(
  providers: readonly LogisticsProviderInterface[],
  question: string,
  ask: (provider: LogisticsProviderInterface) => Promise<T[]>,
  timeoutMs = ANSWER_TIMEOUT_MS,
): Promise<T[]> {
  const ids = new Set<string>();
  for (const { info } of providers) {
    if (ids.has(info.id)) throw new Error(`duplicate provider adapter: ${info.id}`);
    ids.add(info.id);
  }

  const answers = await Promise.all(
    providers.map(async (provider) => {
      try {
        return await withTimeout(ask(provider), timeoutMs);
      } catch (error) {
        console.error(`${question} failed for provider ${provider.info.id}`, error);
        return [];
      }
    }),
  );
  return answers.flat();
}

function toOption({ info }: LogisticsProviderInterface, quote: ProviderQuote): AggregatedQuote {
  const option: AggregatedQuote = {
    provider_id: info.id,
    provider_type: info.type,
    provider_name: info.name,
    estimated_cost_kes: quote.estimated_cost_kes,
    estimated_time: quote.estimated_time,
    collection_type: quote.collection_type,
  };
  const reliability = quote.reliability_score ?? info.reliability_score;
  if (reliability !== undefined) option.reliability_score = reliability;
  if (info.not_accepted?.length) option.not_accepted = [...info.not_accepted];
  if (info.accepted?.length) option.accepted = [...info.accepted];
  if (info.accepted_with_conditions?.length) option.accepted_with_conditions = [...info.accepted_with_conditions];
  if (info.max_size !== undefined) option.max_size = info.max_size;
  if (quote.drop_off_type !== undefined) option.drop_off_type = quote.drop_off_type;
  if (quote.drop_off_point !== undefined) option.drop_off_point = quote.drop_off_point;
  if (quote.collection_point !== undefined) option.collection_point = quote.collection_point;
  if (quote.collection_points !== undefined) option.collection_points = quote.collection_points;
  if (quote.delivery_point !== undefined) option.delivery_point = quote.delivery_point;
  if (quote.max_weight_kg !== undefined) option.max_weight_kg = quote.max_weight_kg;
  if (quote.price_source !== undefined) option.price_source = quote.price_source;
  return option;
}

export async function aggregateQuotes(
  providers: readonly LogisticsProviderInterface[],
  request: QuoteRequest,
  timeoutMs = ANSWER_TIMEOUT_MS,
): Promise<AggregatedQuote[]> {
  const packageType = request.package_type === undefined ? undefined : packageTypeId(request.package_type);
  const willing = providers.filter(({ info }) => packageType === undefined || !info.not_accepted?.includes(packageType));

  const options = await askEach(
    willing,
    "quote",
    async (provider) => {
      const quotes = [(await provider.quote(request)) ?? []].flat();
      return quotes
        // A town alone doesn't say whose door, or where to collect, so the quote must (ADR 0035, ADR 0041).
        .filter(
          (quote) =>
            request.destination_zone_id !== undefined ||
            (quote.collection_type === "office_pickup" ? quote.collection_point : request.include_door_delivery && quote.delivery_point),
        )
        .map((quote) => toOption(provider, quote));
    },
    timeoutMs,
  );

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
