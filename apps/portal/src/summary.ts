import type { Submission } from "@itafika/core";
import type { TicketProps } from "./ticket.js";

import { matchesSearch } from "./choices.js";
import { ZONE_TYPE_OPTIONS } from "./constants.js";
import { priceText, routeText, weightText, zoneName } from "./format.js";
import { findRate } from "./submissions.js";
import type { ProviderRow, RateRow, ReferenceData, ZoneRow } from "./types.js";

export interface ReviewSummary {
  /** Exact reference row used to show the proposed changes. */
  currentRow?: object;
  title: string;
  price: string;
  /** Short facts about the suggestion, one per line. */
  lines: string[];
  /** What would change in a row we already list, as "Price: KES 300 → KES 350". */
  changes: string[];
  /** Other listed prices between the same towns, cheapest first. */
  others: string[];
  /** Why it cannot be approved now. */
  problem: string | null;
}

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));

const RATE_FIELDS: Array<[label: string, show: (rate: RateRow) => string]> = [
  ["Price", (rate) => priceText(rate.base_cost_kes, rate.cost_per_kg_kes)],
  ["Time", (rate) => rate.est_time],
  ["Sending", (rate) => (rate.drop_off_type === "shop_pickup" ? "fetched from the sender" : "taken to the office")],
];

/** What approving would change. Anything the suggestion leaves out stays as it is. */
function changedFields(current: RateRow, suggested: RateRow): string[] {
  const after = { ...current, ...suggested };
  return RATE_FIELDS.filter(([, show]) => show(current) !== show(after)).map(([label, show]) => `${label}: ${show(current)} → ${show(after)}`);
}

function collectionText(rate: RateRow): string {
  return rate.collection_type === "door_delivery" ? "brought to the door" : "collected at the office";
}

const EMPTY: ReviewSummary = { title: "", price: "", lines: [], changes: [], others: [], problem: null };

const FIELD_NAMES: Record<string, string> = {
  phone: "Phone",
  hours: "Opening hours",
  directions: "How to find it",
  accepted: "Takes",
  accepted_with_conditions: "Takes with conditions",
  not_accepted: "Refuses",
  max_size: "Largest parcel",
};
const fieldName = (field: string) => FIELD_NAMES[field] ?? field.replaceAll("_", " ");
/** Kinds of parcel are stored as "electronics;liquids", or as "fragile:Pack it well" when there is a condition. */
const shown = (value: unknown, field?: string) =>
  field === "accepted_with_conditions" ? text(value).replaceAll(/(^|;)(\w+):/g, (_, start, type) => `${start && ". "}${type}: `) : text(value).replaceAll(";", ", ");
const extras = (payload: Submission["payload"]) =>
  Object.keys(FIELD_NAMES)
    .filter((field) => payload[field])
    .map((field) => `${FIELD_NAMES[field]}: ${shown(payload[field], field)}`);

/** What someone sent, for the ticket on the thank-you page. */
export const sentRows = (details: Record<string, string | null>, source: string): TicketProps["rows"] => [
  ...Object.entries(details).map(([field, value]): TicketProps["rows"][number] => [fieldName(field), value === null ? "Removed" : shown(value, field), field !== "phone"]),
  ["How you know", source, true],
];

/** Everything a reviewer needs to decide, in plain words. `waiting` finds new places sent along with a price. */
export function summarize(submission: Submission, reference: ReferenceData, waiting: readonly Submission[]): ReviewSummary {
  const { target, operation, payload } = submission;
  if (payload.redacted === true) return { ...EMPTY, title: "Details removed", problem: "The details were removed, so this can't be approved." };
  if (target === "rates") return summarizeRate(submission, reference, waiting);

  const rows = reference[target] as unknown as Array<Record<string, unknown>>;
  const current = rows.find((row) => row.id === payload.id);
  const title = text(payload.name ?? payload.label ?? payload.id);
  const kind = { zones: "place", providers: "transporter", modes: "transport type" }[target];
  const placeType = ZONE_TYPE_OPTIONS.find(({ value }) => value === payload.type)?.label.toLowerCase() ?? "place";
  const transport = reference.modes.find(({ id }) => id === payload.type)?.label ?? text(payload.type);
  const lines = {
    zones: [`New ${placeType} in ${text(payload.town)}, ${text(payload.county)} county`, ...extras(payload)],
    providers: [`New transporter (${transport})`, ...extras(payload)],
    modes: ["New transport type", text(payload.description)],
  }[target].filter(Boolean);
  if (operation === "create") {
    return { ...EMPTY, title, lines, problem: current ? `We already list this ${kind}.` : null };
  }
  return {
    ...EMPTY,
    title,
    currentRow: current,
    lines: [`Correction to a ${kind}`],
    changes: Object.entries(payload)
      .filter(([field, value]) => text(current?.[field]) !== text(value))
      .map(([field, value]) => `${fieldName(field)}: ${shown(current?.[field], field) || "blank"} → ${shown(value, field) || "blank"}`),
    problem: current ? null : `We no longer list this ${kind}.`,
  };
}

/** Listed prices that match every word, for finding one to remove. */
export function searchRates(reference: ReferenceData, query: string): Array<{ rate: RateRow; title: string; price: string; lines: string[] }> {
  if (!query.trim()) return [];
  const zones = new Map(reference.zones.map((zone) => [zone.id, zone]));
  const providers = new Map(reference.providers.map((provider) => [provider.id, provider.name]));
  return reference.rates
    .map((rate) => {
      const from = zones.get(rate.origin_zone_id) ?? { name: rate.origin_zone_id, town: rate.origin_zone_id };
      const to = zones.get(rate.destination_zone_id) ?? { name: rate.destination_zone_id, town: rate.destination_zone_id };
      return {
        rate,
        title: routeText(from, to),
        price: priceText(rate.base_cost_kes, rate.cost_per_kg_kes),
        lines: [
          `${providers.get(rate.provider_id) ?? rate.provider_id}, ${weightText(rate.max_weight_kg)}, ${collectionText(rate)}`,
          `From ${from.name} to ${to.name}`,
        ],
      };
    })
    .filter(({ title, lines }) => matchesSearch([title, ...lines].join(" "), query));
}

function summarizeRate(submission: Submission, reference: ReferenceData, waiting: readonly Submission[]): ReviewSummary {
  const rate = submission.payload as unknown as RateRow;
  const added = <T>(target: "zones" | "providers", id: string) =>
    waiting.find((item) => item.target === target && item.operation === "create" && item.payload.id === id)?.payload as T | undefined;
  const missing: string[] = [];
  const toApproveFirst: string[] = [];

  const find = <T extends { id: string; name: string }>(target: "zones" | "providers", rows: readonly T[], id: string): T | undefined => {
    const listed = rows.find((row) => row.id === id);
    if (listed) return listed;
    const waitingRow = added<T>(target, id);
    if (waitingRow) toApproveFirst.push(waitingRow.name);
    else missing.push(id);
    return waitingRow;
  };
  const transporter = find<ProviderRow>("providers", reference.providers, rate.provider_id);
  const from = find<ZoneRow>("zones", reference.zones, rate.origin_zone_id);
  const to = find<ZoneRow>("zones", reference.zones, rate.destination_zone_id);

  const current = findRate(reference.rates, rate);
  const places = (row: ZoneRow | undefined) => row ?? { name: "Unknown place", town: "Unknown place" };
  const town = (id: string) => reference.zones.find((zone) => zone.id === id)?.town;
  // Compare like with like: for each route, only the price that a parcel of this weight would get.
  const takesIt = (row: RateRow) => (row.max_weight_kg ?? Infinity) >= (rate.max_weight_kg ?? 0);
  const sameTowns = reference.rates.filter(
    (row) =>
      row !== current && takesIt(row) && from && to && town(row.origin_zone_id) === from.town && town(row.destination_zone_id) === to.town,
  );
  const alike = sameTowns.filter(
    (row) =>
      !sameTowns.some(
        (other) =>
          other.provider_id === row.provider_id &&
          other.origin_zone_id === row.origin_zone_id &&
          other.destination_zone_id === row.destination_zone_id &&
          other.collection_type === row.collection_type &&
          (other.max_weight_kg ?? Infinity) < (row.max_weight_kg ?? Infinity),
      ),
  );

  let problem: string | null = null;
  if (missing.length > 0) problem = `This can't be approved, because we don't list ${missing.join(" or ")}.`;
  else if (toApproveFirst.length > 0) problem = `Approve ${toApproveFirst.join(" and ")} first.`;
  else if (submission.operation === "create" && current) problem = `We already list this route at ${priceText(current.base_cost_kes, current.cost_per_kg_kes)} (${weightText(current.max_weight_kg)}).`;
  else if (submission.operation === "update" && !current) problem = "We no longer list a price for this route and weight, so there is nothing to correct.";

  return {
    currentRow: current,
    title: routeText(places(from), places(to)),
    price: priceText(rate.base_cost_kes, rate.cost_per_kg_kes),
    lines: [
      transporter?.name ?? rate.provider_id,
      from && to && from.town !== to.town ? `From ${from.name} to ${to.name}` : "",
      [rate.est_time, weightText(rate.max_weight_kg), rate.drop_off_type === "shop_pickup" ? "fetched from the sender" : "", collectionText(rate)].filter(Boolean).join(", "),
    ].filter(Boolean),
    changes:
      submission.operation === "update" && current
        ? changedFields(current, rate)
        : [],
    others: [...new Set(alike
      .sort((a, b) => a.base_cost_kes - b.base_cost_kes)
      .map((row) => {
        const name = reference.providers.find((provider) => provider.id === row.provider_id)?.name ?? row.provider_id;
        // The same transporter can serve two places in one town.
        const where = row.provider_id === rate.provider_id ? ` to ${zoneName(reference, row.destination_zone_id)}` : "";
        return `${name}${where} ${priceText(row.base_cost_kes, row.cost_per_kg_kes)} (${weightText(row.max_weight_kg)}${row.collection_type === "door_delivery" ? ", to the door" : ""})`;
      }))],
    problem,
  };
}
