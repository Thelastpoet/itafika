import type { ProviderRow, ZoneRow } from "./types.js";

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-KE", { dateStyle: "medium" });
}

export function zoneName(reference: { zones: readonly ZoneRow[] }, id: unknown): string {
  const zone = reference.zones.find((row) => row.id === id);
  return zone ? `${zone.name}, ${zone.town}` : String(id);
}

export function providerName(reference: { providers: readonly ProviderRow[] }, id: unknown): string {
  return reference.providers.find((row) => row.id === id)?.name ?? String(id);
}

export function priceText(base: number, perKg: number): string {
  if (base === 0 && perKg) return `KES ${perKg} per kg`;
  return `KES ${base.toLocaleString("en-KE")}${perKg ? ` + ${perKg} per kg` : ""}`;
}

export function weightText(maxWeightKg: number | null): string {
  return maxWeightKg === null ? "no weight limit" : `up to ${maxWeightKg} kg`;
}

/** Towns for a trip between towns, place names for one inside a town. */
export function routeText(from: { name: string; town: string }, to: { name: string; town: string }): string {
  const start = from.town.trim();
  const end = to.town.trim();
  return start && start === end ? `${from.name} to ${to.name}` : `${start || "…"} to ${end || "…"}`;
}

/** Only http(s) links are safe to show as a link: these come from the public. */
export function safeLink(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}
