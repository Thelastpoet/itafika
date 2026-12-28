import { formatConditions, phoneNumber } from "@itafika/core";
import type { ListedPrice, ProviderSubmissionRequest, SubmissionCreateRequest, TransporterDetails } from "@itafika/core";

import { KENYA_COUNTIES } from "./constants.js";
import type { ModeRow, ProviderRow, RateRow, ZoneRow } from "./types.js";
import type { NewZoneValues, PlaceDetailValues, RateFormValues } from "./validation.js";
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

type RateKey = Pick<RateRow, "provider_id" | "origin_zone_id" | "destination_zone_id" | "max_weight_kg" | "collection_type">;

export function findRate(rows: readonly RateRow[], key: RateKey): RateRow | undefined {
  return rows.find(
    (row) =>
      row.provider_id === key.provider_id &&
      row.origin_zone_id === key.origin_zone_id &&
      row.destination_zone_id === key.destination_zone_id &&
      row.max_weight_kg === key.max_weight_kg &&
      row.collection_type === key.collection_type,
  );
}

const optionalNumber = (value: string) => (value.trim() ? Number(value) : null);
const weightLimit = (value: string) => (value === NO_LIMIT ? null : optionalNumber(value));

/** The listed price that this one would replace: the same weight (ADR 0034) and way to collect (ADR 0041). */
export function replacedPrice(
  { max_weight_kg, collection_type }: Pick<RateFormValues, "max_weight_kg" | "collection_type">,
  listed: readonly ListedPrice[],
): ListedPrice | undefined {
  return listed.find((price) => price.max_weight_kg === weightLimit(max_weight_kg) && price.collection_type === collection_type);
}

/** A price for a weight that is already listed is sent as a correction, not a new row. */
export function rateDraft(values: RateFormValues, listed: readonly ListedPrice[]): ProviderSubmissionRequest {
  const source = values.source.trim();
  return {
    target: "rates",
    operation: replacedPrice(values, listed) ? "update" : "create",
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

const placeDetail = (field: keyof PlaceDetailValues, value: string) =>
  field === "phone" ? phoneNumber(value) : value.trim() || null;

/** Only the details that differ from what we list. One that was blanked is sent as null, which clears it. */
export function changedDetails(values: PlaceDetailValues, listed: Partial<PlaceDetailValues>): Record<string, string | null> {
  const fields = Object.keys(values) as Array<keyof PlaceDetailValues>;
  return Object.fromEntries(
    fields.map((field) => [field, placeDetail(field, values[field])] as const).filter(([field, value]) => value !== (listed[field] ?? null)),
  );
}

export function zoneUpdateDraft({ id, name, type, town, county }: ZoneRow, details: Record<string, string | null>, source: string): Draft {
  return { target: "zones", operation: "update", payload: { id, name, type, town, county, ...details }, source: source.trim() };
}

export function zoneDraft(id: string, values: NewZoneValues, source: string, details: Record<string, string | null> = {}): Draft {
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
      ...details,
    },
    source: source.trim(),
  };
}

/** What a transporter says about each kind of parcel. Blank means we don't know (ADR 0043). */
export type Carries = Record<string, { answer: "" | "accepted" | "accepted_with_conditions" | "not_accepted"; condition?: string }>;

type ParcelLimits = Pick<TransporterDetails, "accepted" | "accepted_with_conditions" | "not_accepted" | "max_size">;

export function carriesOf({ accepted = [], accepted_with_conditions = [], not_accepted = [] }: ParcelLimits): Carries {
  return Object.fromEntries<Carries[string]>([
    ...accepted.map((type) => [type, { answer: "accepted" }] as const),
    ...accepted_with_conditions.map(({ package_type, condition }) => [package_type, { answer: "accepted_with_conditions", condition }] as const),
    ...not_accepted.map((type) => [type, { answer: "not_accepted" }] as const),
  ]);
}

/** Only the limits that differ from what we list. */
export function changedLimits(carries: Carries, maxSize: string, listed: ParcelLimits): Record<string, string | null> {
  const kinds = (limits: Carries, answer: string) => Object.keys(limits).filter((type) => limits[type]!.answer === answer).sort();
  const types = (limits: Carries, answer: string) => kinds(limits, answer).join(";") || null;
  const conditions = (limits: Carries) =>
    formatConditions(kinds(limits, "accepted_with_conditions").map((type) => ({ package_type: type, condition: limits[type]!.condition ?? "" }))) || null;
  const before = carriesOf(listed);
  const after = {
    accepted: types(carries, "accepted"),
    accepted_with_conditions: conditions(carries),
    not_accepted: types(carries, "not_accepted"),
    max_size: maxSize.trim() || null,
  };
  const current: Record<string, string | null> = {
    accepted: types(before, "accepted"),
    accepted_with_conditions: conditions(before),
    not_accepted: types(before, "not_accepted"),
    max_size: listed.max_size ?? null,
  };
  return Object.fromEntries(Object.entries(after).filter(([field, value]) => value !== current[field]));
}

export function providerUpdateDraft({ id, name, type }: ProviderRow, limits: Record<string, string | null>, source: string): Draft {
  return { target: "providers", operation: "update", payload: { id, name, type, ...limits }, source: source.trim() };
}

export function providerDraft(name: string, type: string, source: string, limits: Record<string, string | null> = {}): Draft {
  return {
    target: "providers",
    operation: "create",
    payload: { id: slugId(name), name: name.trim(), type, reliability_score: null, ...limits },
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
