import type { ReferenceExport } from "@itafika/core";

export interface ProviderRow {
  id: string;
  name: string;
  type: string;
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
  source: string;
}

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

export interface PortalContext {
  /** Null until the delivery data has loaded. */
  reference: ReferenceData | null;
  referenceError: string | null;
  refreshReference: () => Promise<void>;
  contributorName: string;
  setContributorName: (name: string) => void;
  moderatorToken: string;
  setModeratorToken: (token: string) => void;
  providerToken: string;
  setProviderToken: (token: string) => void;
  /** What the contributor just sent, for the thank-you page. */
  sentItems: string[];
  setSentItems: (items: string[]) => void;
  navigate: (path: string) => void;
}

export interface RouteProps {
  context: PortalContext;
  params: Record<string, string>;
}
