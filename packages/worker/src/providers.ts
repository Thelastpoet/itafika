import type { Provider, Rate, Zone } from "@itafika/core";
import { StaticRateAdapter, type LogisticsProviderInterface } from "@itafika/adapters";

export interface AdapterContext {
  provider: Provider;
  /** The listed prices for this route, for when the provider's own system is down. */
  rates: readonly Rate[];
  /** The places in the shop's and the customer's towns. */
  zones: readonly Zone[];
  /** Holds the Worker's secrets, such as the key for the provider's system. */
  env: Env;
}

export type AdapterFactory = (context: AdapterContext) => LogisticsProviderInterface;
export type AdapterRegistry = Readonly<Record<string, AdapterFactory>>;

/**
 * Providers with their own system, by provider id. Any provider not listed here uses the prices
 * in the database. To connect one, write its adapter (spec/adapter-contract.md) and add a line:
 *
 *   fastcourier: ({ provider, env }) => new FastCourierAdapter(provider, env.FASTCOURIER_KEY),
 */
export const LIVE_ADAPTERS: AdapterRegistry = {};

export function adapterFor(context: AdapterContext, registry: AdapterRegistry): LogisticsProviderInterface {
  const { provider, rates, zones } = context;
  const live = Object.hasOwn(registry, provider.id) ? registry[provider.id] : undefined;
  return live ? live(context) : new StaticRateAdapter({ provider, rates, zones });
}
