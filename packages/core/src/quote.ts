import type { PriceSource, Rate } from "./types.js";

// Every place this runs has it, but the shared settings name no browser or server types.
declare const URL: { canParse(url: string): boolean };

export function estimateCostKes(rate: Pick<Rate, "base_cost_kes" | "cost_per_kg_kes">, weightKg: number): number {
  const raw = rate.base_cost_kes + Math.ceil(weightKg) * rate.cost_per_kg_kes;
  return Math.round(raw / 10) * 10;
}

export function rateAppliesToWeight(rate: Pick<Rate, "max_weight_kg">, weightKg: number): boolean {
  return rate.max_weight_kg === undefined || weightKg <= rate.max_weight_kg;
}

/**
 * How a listed price is known, with the first web address in the source pulled out (ADR 0039).
 * People type sources, so one that only looks like an address stays plain text.
 */
export function priceSource({ source, checked_on }: Pick<Rate, "source" | "checked_on">): PriceSource {
  const url = /https?:\/\/[^\s()<>"]+/.exec(source)?.[0].replace(/[.,;:]+$/, "");
  return { text: source, ...(url && URL.canParse(url) && { url }), ...(checked_on !== undefined && { checked_on }) };
}

/** Whether `a` is for lighter parcels than `b`. A rate with no limit is the heaviest. */
export function isLighterBand(a: Pick<Rate, "max_weight_kg">, b: Pick<Rate, "max_weight_kg">): boolean {
  return (a.max_weight_kg ?? Infinity) < (b.max_weight_kg ?? Infinity);
}
