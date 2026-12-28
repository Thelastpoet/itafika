import type { TicketProps } from "./ticket.js";
import type { CollectionType, ListedNames, ReferenceExport } from "@itafika/core";

export interface ProviderRow {
  id: string;
  name: string;
  type: string;
  not_accepted?: string | null;
  accepted?: string | null;
  accepted_with_conditions?: string | null;
  max_size?: string | null;
}

export interface ZoneRow {
  id: string;
  name: string;
  town: string;
  county: string;
  type: string;
}

export interface ModeRow {
  id: string;
  label: string;
}

export interface RateRow {
  provider_id: string;
  origin_zone_id: string;
  destination_zone_id: string;
  base_cost_kes: number;
  cost_per_kg_kes: number;
  est_time: string;
  max_weight_kg: number | null;
  collection_type: CollectionType;
  drop_off_type?: string;
  source: string;
  checked_on?: string | null;
}

/** The full lists. Only the review page gets them (ADR 0030). */
export interface ReferenceData {
  providers: ProviderRow[];
  zones: ZoneRow[];
  modes: ModeRow[];
  rates: RateRow[];
}

/** The export types its rows as plain objects; the columns are fixed by spec/data/SCHEMA.md. */
export function toReferenceData({ tables }: ReferenceExport): ReferenceData {
  return {
    providers: tables.providers as unknown as ProviderRow[],
    zones: tables.zones as unknown as ZoneRow[],
    modes: tables.modes as unknown as ModeRow[],
    rates: tables.rates as unknown as RateRow[],
  };
}

export interface Sent {
  ticket: TicketProps;
  /** What to offer next, so that someone with more to add can carry on. */
  again: { label: string; path: string };
}

export interface PortalContext {
  /** The names the forms offer. Null until they have loaded. */
  names: ListedNames | null;
  namesError: string | null;
  refreshNames: () => Promise<void>;
  contributorName: string;
  setContributorName: (name: string) => void;
  /** What the contributor just sent, for the thank-you page. */
  sent: Sent | null;
  setSent: (sent: Sent) => void;
  navigate: (path: string) => void;
}

export interface RouteProps {
  context: PortalContext;
}
