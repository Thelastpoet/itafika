import { randomUUID } from "node:crypto";
import { estimateCostKes, isLighterBand, rateAppliesToWeight } from "@itafika/core";
import type { CollectionPoint, Rate, Zone } from "@itafika/core";
import type {
  BookingOrder,
  BookingResult,
  CoverageQuery,
  LogisticsProviderInterface,
  ProviderCoverage,
  ProviderQuote,
  StaticAdapterOptions,
} from "./types.js";

/** Keeps the lightest weight band of each route, so a parcel never gets a heavier band's price (ADR 0034). */
function lightestBands(rates: readonly Rate[]): Rate[] {
  const isSameRoute = (a: Rate, b: Rate) =>
    a.origin_zone_id === b.origin_zone_id && a.destination_zone_id === b.destination_zone_id;
  return rates.filter((rate) => !rates.some((other) => isSameRoute(rate, other) && isLighterBand(other, rate)));
}

export class StaticRateAdapter implements LogisticsProviderInterface {
  readonly info;
  readonly #rates;
  readonly #zonesById: Map<string, Zone>;

  constructor(options: StaticAdapterOptions) {
    this.info = options.provider;
    this.#rates = options.rates.filter((rate) => rate.provider_id === options.provider.id);
    this.#zonesById = new Map((options.zones ?? []).map((zone) => [zone.id, zone]));
  }

  #collectionPoint(zoneId: string): CollectionPoint {
    const zone = this.#zonesById.get(zoneId);
    if (!zone) return { zone_id: zoneId, name: zoneId };
    return { zone_id: zone.id, name: zone.name, town: zone.town };
  }

  /** A rate counts for the whole town it starts in (ADR 0031). */
  #startsFrom(rate: Rate, originZoneId: string): boolean {
    if (rate.origin_zone_id === originZoneId) return true;
    const town = this.#zonesById.get(originZoneId)?.town;
    return town !== undefined && this.#zonesById.get(rate.origin_zone_id)?.town === town;
  }

  async quote(request: Parameters<LogisticsProviderInterface["quote"]>[0]): Promise<ProviderQuote | null> {
    const serving = this.#rates.filter(
      (rate) =>
        this.#startsFrom(rate, request.origin_zone_id) &&
        rate.destination_zone_id === request.destination_zone_id &&
        rateAppliesToWeight(rate, request.package_weight_kg),
    );
    const candidates = lightestBands(serving).map((rate): ProviderQuote => {
      const quote: ProviderQuote = {
        estimated_cost_kes: estimateCostKes(rate, request.package_weight_kg),
        estimated_time: rate.est_time,
        collection_type: rate.collection_type,
      };
      if (this.info.reliability_score !== undefined) quote.reliability_score = this.info.reliability_score;
      if (this.#zonesById.has(rate.origin_zone_id)) quote.drop_off_point = this.#collectionPoint(rate.origin_zone_id);
      // For office pickup the collection point is the route's destination zone.
      if (rate.collection_type === "office_pickup") {
        quote.collection_point = this.#collectionPoint(rate.destination_zone_id);
      }
      return quote;
    });

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => a.estimated_cost_kes - b.estimated_cost_kes);
    return candidates[0] ?? null;
  }

  async book(_order: BookingOrder): Promise<BookingResult> {
    return {
      provider_ref: `${this.info.id}_${randomUUID().replace(/-/g, "")}`,
      // A price list cannot confirm a booking. Someone has to ask the provider.
      status: "booking_requested",
    };
  }

  async coverage(query: CoverageQuery): Promise<ProviderCoverage[]> {
    // Group the routes this provider runs into the town by handover type.
    const byType = new Map<ProviderCoverage["collection_type"], { zones: Set<string>; from: number }>();
    const serving = this.#rates.filter(
      (rate) =>
        this.#startsFrom(rate, query.origin_zone_id) &&
        this.#zonesById.get(rate.destination_zone_id)?.town === query.destination_town,
    );
    for (const rate of lightestBands(serving)) {
      const group = byType.get(rate.collection_type) ?? { zones: new Set<string>(), from: Infinity };
      group.zones.add(rate.destination_zone_id);
      group.from = Math.min(group.from, rate.base_cost_kes);
      byType.set(rate.collection_type, group);
    }

    return [...byType].map(([collection_type, { zones, from }]) => ({
      collection_type,
      collection_points: [...zones].map((zoneId) => this.#collectionPoint(zoneId)),
      from_cost_kes: from,
    }));
  }
}
