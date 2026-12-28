import { phoneNumber } from "@itafika/core";

export type FieldErrors<T extends string> = Partial<Record<T, string>>;

/** The weight choice for a price with no limit. Blank means nothing was chosen. */
export const NO_LIMIT = "none";

export interface RateFormValues {
  provider_id: string;
  origin_zone_id: string;
  destination_zone_id: string;
  base_cost_kes: string;
  cost_per_kg_kes: string;
  est_time: string;
  max_weight_kg: string;
  drop_off_type: string;
  collection_type: string;
  source: string;
}

function nonEmpty(value: string): boolean {
  return value.trim().length > 0;
}

const ZONE_TYPE_SEGMENTS: Record<string, string> = {
  cbd_hub: "CBD",
  stage: "STG",
  residential_area: "RES",
};

/** Turn a free-text name into a backend-valid provider/mode id (^[a-z][a-z0-9_]*$). */
export function slugId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!slug) return "";
  return /^[a-z]/.test(slug) ? slug : `x_${slug}`;
}

/**
 * The number that ends a new place's id. It is random because the next free number is
 * unknowable here: places waiting for review are not in the public data.
 */
export function newZoneNumber(): string {
  return String(100_000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 900_000));
}

/** Build a backend-valid zone id (ZONE_<TOWN>_<CBD|STG|RES>_<number>) from friendly inputs. */
export function buildZoneId(town: string, type: string, number: string): string {
  const townCode = town.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "");
  const segment = ZONE_TYPE_SEGMENTS[type] ?? "STG";
  if (!townCode) return "";
  return `ZONE_${townCode}_${segment}_${number}`;
}

/** What helps someone who is going to a place. All optional. */
export interface PlaceDetailValues {
  phone: string;
  hours: string;
  directions: string;
}

export interface NewProviderValues {
  name: string;
  type: string;
}

export interface NewZoneValues {
  name: string;
  type: string;
  town: string;
  county: string;
  lat: string;
  lng: string;
}

export function validatePlaceDetails(values: PlaceDetailValues): FieldErrors<keyof PlaceDetailValues> {
  return nonEmpty(values.phone) && phoneNumber(values.phone) === null ? { phone: "Enter ten digits, such as 0722 000 000." } : {};
}

/** Validate the inline "add a new provider" mini-form (id is generated, not typed). */
export function validateNewProvider(values: NewProviderValues): FieldErrors<keyof NewProviderValues> {
  const errors: FieldErrors<keyof NewProviderValues> = {};
  if (!nonEmpty(values.name)) errors.name = "Enter their name.";
  if (!nonEmpty(values.type)) errors.type = "Choose how they move parcels.";
  return errors;
}

/** Validate the inline "add a new place" mini-form (id is generated, not typed). */
export function validateNewZone(values: NewZoneValues): FieldErrors<keyof NewZoneValues> {
  const errors: FieldErrors<keyof NewZoneValues> = {};
  if (!nonEmpty(values.name)) errors.name = "Enter the place name.";
  if (values.type !== "cbd_hub" && values.type !== "stage" && values.type !== "residential_area") {
    errors.type = "Choose a place type.";
  }
  if (!nonEmpty(values.town)) errors.town = "Enter the town.";
  if (!nonEmpty(values.county)) errors.county = "Choose the county.";

  const hasLat = nonEmpty(values.lat);
  const hasLng = nonEmpty(values.lng);
  if (hasLat !== hasLng) {
    errors.lat = "Latitude and longitude must both be set or both blank.";
    errors.lng = "Latitude and longitude must both be set or both blank.";
  } else if (hasLat && hasLng) {
    const lat = parseFloatValue(values.lat);
    const lng = parseFloatValue(values.lng);
    if (lat === null || lat < -5 || lat > 5) errors.lat = "Latitude must be between -5 and 5.";
    if (lng === null || lng < 33 || lng > 42) errors.lng = "Longitude must be between 33 and 42.";
  }
  return errors;
}

function parseInteger(value: string): number | null {
  if (!nonEmpty(value)) return null;
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
}

function parseFloatValue(value: string): number | null {
  if (!nonEmpty(value)) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function validateRateForm(values: RateFormValues): FieldErrors<keyof RateFormValues> {
  const errors: FieldErrors<keyof RateFormValues> = {};
  if (!nonEmpty(values.provider_id)) errors.provider_id = "Choose who carries the parcel.";
  if (!nonEmpty(values.origin_zone_id)) errors.origin_zone_id = "Choose where the parcel starts.";
  if (!nonEmpty(values.destination_zone_id)) errors.destination_zone_id = "Choose where the parcel goes.";
  else if (nonEmpty(values.origin_zone_id) && values.origin_zone_id === values.destination_zone_id) {
    errors.destination_zone_id = "Origin and destination must be different.";
  }

  const baseCost = parseInteger(values.base_cost_kes);
  if (baseCost === null || baseCost < 0) errors.base_cost_kes = "Enter a whole number, 0 or more.";

  const perKg = parseInteger(values.cost_per_kg_kes);
  if (perKg === null || perKg < 0) errors.cost_per_kg_kes = "Enter a whole number, 0 or more.";

  if (!nonEmpty(values.est_time)) errors.est_time = "Say how long it takes.";

  if (nonEmpty(values.max_weight_kg) && values.max_weight_kg !== NO_LIMIT) {
    const maxWeight = parseFloatValue(values.max_weight_kg);
    if (maxWeight === null || maxWeight <= 0) errors.max_weight_kg = "Enter a number above 0, or leave it blank.";
  }

  if (values.drop_off_type !== "office_drop_off" && values.drop_off_type !== "shop_pickup") {
    errors.drop_off_type = "Choose how they get the parcel.";
  }

  if (values.collection_type !== "office_pickup" && values.collection_type !== "door_delivery") {
    errors.collection_type = "Choose how the customer gets the parcel.";
  }

  if (!nonEmpty(values.source)) errors.source = "Tell us how you know this.";
  return errors;
}
