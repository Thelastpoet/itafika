import type { Submission } from "@itafika/core";

import type { ReferenceData } from "./types.js";

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" });
}

/** "at_sorting_hub" -> "At sorting hub" */
export function humanize(value: string): string {
  const words = value.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function zoneName(reference: ReferenceData | null, id: unknown): string {
  const zone = reference?.zones.find((row) => row.id === id);
  return zone ? `${zone.name}, ${zone.town}` : String(id);
}

export function providerName(reference: ReferenceData | null, id: unknown): string {
  return reference?.providers.find((row) => row.id === id)?.name ?? String(id);
}

export function describeSubmission({ target, payload }: Submission, reference: ReferenceData | null): string {
  if (payload.redacted === true) return "Details removed";
  if (target === "rates") {
    return `${providerName(reference, payload.provider_id)}: ${zoneName(reference, payload.origin_zone_id)} to ${zoneName(reference, payload.destination_zone_id)}`;
  }
  return String(payload.name ?? payload.label ?? payload.id);
}

/** Only http(s) links are safe to show as a link: this one comes from whoever made the booking. */
export function safeLink(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}
