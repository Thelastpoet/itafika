import { randomUUID } from "node:crypto";
import { estimateCostKes, isLighterBand, priceSource, rateAppliesToWeight } from "@itafika/core";
import type { CollectionPoint, QuoteRequest, Rate, Zone } from "@itafika/core";
import type {
  BookingOrder,
  BookingResult,
  CoverageQuery,
  LogisticsProviderInterface,
  ProviderCoverage,
  ProviderQuote,
  StaticAdapterOptions,
} from "./types.js";

/**
 * Keeps the lightest weight band of each route, so a parcel never gets a heavier band's price
 * (ADR 0034). Office and door prices are separate, so one never hides the other (ADR 0041).
 */
function lightestBands(rates: readonly Rate[]): Rate[] {
  const isSameRoute = (a: Rate, b: Rate) =>
    a.origin_zone_id === b.origin_zone_id && a.destination_zone_id === b.destination_zone_id && a.collection_type === b.collection_type;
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
    const { id, name, town, directions, phone, hours } = zone;
    return { zone_id: id, name, town, ...(directions && { directions }), ...(phone && { phone }), ...(hours && { hours }) };
  }

  /**
   * A rate from an office counts for the whole town it is in, because the shop takes the parcel
   * there (ADR 0031). When the provider fetches the parcel, it counts only from that place (ADR 0036).
   */
  #startsFrom(rate: Rate, originZoneId: string): boolean {
    if (rate.origin_zone_id === originZoneId) return true;
    if (rate.drop_off_type === "shop_pickup") return false;
    const town = this.#zonesById.get(originZoneId)?.town;
    return town !== undefined && this.#zonesById.get(rate.origin_zone_id)?.town === town;
  }

  /**
   * The customer can collect anywhere in their town, but a door delivery is to one place (ADR 0035).
   * A shop that sends only a town can ask to see every door delivery in it (ADR 0041).
   */
  #reaches(rate: Rate, { destination_zone_id, destination_town, include_door_delivery }: QuoteRequest): boolean {
    if (rate.destination_zone_id === destination_zone_id) return true;
    if (rate.collection_type === "door_delivery" && (destination_zone_id !== undefined || !include_door_delivery)) return false;
    const town = destination_town ?? (destination_zone_id && this.#zonesById.get(destination_zone_id)?.town);
    return town !== undefined && this.#zonesById.get(rate.destination_zone_id)?.town === town;
  }

  async quote(request: QuoteRequest): Promise<ProviderQuote[] | null> {
    const serving = this.#rates.filter(
      (rate) =>
        this.#startsFrom(rate, request.origin_zone_id) &&
        this.#reaches(rate, request) &&
        rateAppliesToWeight(rate, request.package_weight_kg),
    );
    // A customer who picked one of this provider's own places gets that one, not the others.
    const isPicked = (rate: Rate) => rate.collection_type === "office_pickup" && rate.destination_zone_id === request.destination_zone_id;
    const isWanted = serving.some(isPicked) ? (rate: Rate) => rate.collection_type === "door_delivery" || isPicked(rate) : () => true;

    const cheapest = new Map<string, { rate: Rate; cost: number }>();
    for (const rate of lightestBands(serving.filter(isWanted))) {
      const key = `${rate.destination_zone_id}|${rate.collection_type}|${rate.drop_off_type}`;
      const cost = estimateCostKes(rate, request.package_weight_kg);
      if (cost < (cheapest.get(key)?.cost ?? Infinity)) cheapest.set(key, { rate, cost });
    }

    // Places with the same terms are one option with several places to collect from. Each door is its own.
    const options = new Map<string, ProviderQuote>();
    for (const { rate, cost } of cheapest.values()) {
      const door = rate.collection_type === "door_delivery" ? rate.destination_zone_id : null;
      const key = JSON.stringify([door, rate.drop_off_type, rate.origin_zone_id, cost, rate.est_time]);
      const option = options.get(key) ?? this.#toQuote(rate, cost);
      options.set(key, option);
      // One option can cover several places, so it promises no more than all of them do.
      if (rate.max_weight_kg !== undefined) option.max_weight_kg = Math.min(option.max_weight_kg ?? Infinity, rate.max_weight_kg);
      if ((rate.checked_on ?? "") < (option.price_source?.checked_on ?? "")) option.price_source = priceSource(rate);
      if (rate.collection_type === "office_pickup") {
        option.collection_points = [...(option.collection_points ?? []), this.#collectionPoint(rate.destination_zone_id)];
      }
    }
    if (options.size === 0) return null;

    for (const option of options.values()) {
      if (!option.collection_points) continue;
      option.collection_points.sort((a, b) => a.name.localeCompare(b.name));
      option.collection_point = option.collection_points[0];
    }
    return [...options.values()].sort((a, b) => a.estimated_cost_kes - b.estimated_cost_kes);
  }

  #toQuote(rate: Rate, cost: number): ProviderQuote {
    const quote: ProviderQuote = {
      estimated_cost_kes: cost,
      estimated_time: rate.est_time,
      collection_type: rate.collection_type,
      drop_off_type: rate.drop_off_type ?? "office_drop_off",
      price_source: priceSource(rate),
    };
    if (rate.collection_type === "door_delivery") quote.delivery_point = this.#collectionPoint(rate.destination_zone_id);
    if (this.info.reliability_score !== undefined) quote.reliability_score = this.info.reliability_score;
    if (quote.drop_off_type === "office_drop_off" && this.#zonesById.has(rate.origin_zone_id)) {
      quote.drop_off_point = this.#collectionPoint(rate.origin_zone_id);
    }
    return quote;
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
