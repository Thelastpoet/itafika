import type { ListedPrice, ProviderSubmissionRequest, SubmissionCreateRequest } from "@itafika/core";

import { KENYA_COUNTIES } from "./constants.js";
import type { ModeRow, ProviderRow, RateRow, ZoneRow } from "./types.js";
import type { NewZoneValues, RateFormValues } from "./validation.js";
import { NO_LIMIT, slugId } from "./validation.js";

type Draft = Omit<SubmissionCreateRequest, "submitted_by">;

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function findProvider(rows: readonly ProviderRow[], name: string): ProviderRow | undefined {
  return rows.find((row) => sameText(row.name, name) || row.id === slugId(name));
}

export function findMode(rows: readonly ModeRow[], label: string): ModeRow | undefined {
  return rows.find((row) => sameText(row.label, label) || row.id === slugId(label));
}

export function findZone(rows: readonly ZoneRow[], name: string, town: string): ZoneRow | undefined {
  return rows.find((row) => sameText(row.name, name) && sameText(row.town, town));
}

/** The county of a town we list, or one that shares its name with the town, such as Nakuru. */
export function countyOf(town: string, zones: readonly ZoneRow[]): string | undefined {
  return zones.find((zone) => sameText(zone.town, town))?.county ?? KENYA_COUNTIES.find((county) => sameText(county, town));
}

type RateKey = Pick<RateRow, "provider_id" | "origin_zone_id" | "destination_zone_id" | "max_weight_kg">;

export function findRate(rows: readonly RateRow[], key: RateKey): RateRow | undefined {
  return rows.find(
    (row) =>
      row.provider_id === key.provider_id &&
      row.origin_zone_id === key.origin_zone_id &&
      row.destination_zone_id === key.destination_zone_id &&
      row.max_weight_kg === key.max_weight_kg,
  );
}

const optionalNumber = (value: string) => (value.trim() ? Number(value) : null);
const weightLimit = (value: string) => (value === NO_LIMIT ? null : optionalNumber(value));

/** The listed price that this one would replace: the one for the same weight (ADR 0034). */
export function replacedPrice(maxWeightKg: string, listed: readonly ListedPrice[]): ListedPrice | undefined {
  return listed.find((price) => price.max_weight_kg === weightLimit(maxWeightKg));
}

/** A price for a weight that is already listed is sent as a correction, not a new row. */
export function rateDraft(values: RateFormValues, listed: readonly ListedPrice[]): ProviderSubmissionRequest {
  const source = values.source.trim();
  return {
    target: "rates",
    operation: replacedPrice(values.max_weight_kg, listed) ? "update" : "create",
    payload: {
      provider_id: values.provider_id,
      origin_zone_id: values.origin_zone_id,
      destination_zone_id: values.destination_zone_id,
      base_cost_kes: Number(values.base_cost_kes),
      cost_per_kg_kes: Number(values.cost_per_kg_kes),
      est_time: values.est_time.trim(),
      max_weight_kg: weightLimit(values.max_weight_kg),
      drop_off_type: values.drop_off_type,
      collection_type: values.collection_type,
      source,
    },
    source,
  };
}

export function zoneDraft(id: string, values: NewZoneValues, source: string): Draft {
  return {
    target: "zones",
    operation: "create",
    payload: {
      id,
      name: values.name.trim(),
      type: values.type,
      town: values.town.trim(),
      county: values.county,
      lat: optionalNumber(values.lat),
      lng: optionalNumber(values.lng),
    },
    source: source.trim(),
  };
}

export function providerDraft(name: string, type: string, source: string): Draft {
  return {
    target: "providers",
    operation: "create",
    payload: { id: slugId(name), name: name.trim(), type, reliability_score: null },
    source: source.trim(),
  };
}

export function modeDraft(label: string, description: string, source: string): Draft {
  return {
    target: "modes",
    operation: "create",
    payload: {
      id: slugId(label),
      label: label.trim(),
      description: description.trim() || null,
      source: source.trim(),
    },
    source: source.trim(),
  };
}
