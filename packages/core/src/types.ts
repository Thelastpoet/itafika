import type { ParcelCondition } from "./conditions.js";
import type { components } from "./types.gen.js";

export type ZoneType = components["schemas"]["ZoneType"];
export type ProviderType = components["schemas"]["ProviderType"];
export type Mode = components["schemas"]["Mode"];
export type CollectionType = components["schemas"]["CollectionType"];
export type DropOffType = components["schemas"]["DropOffType"];
export type CollectionPoint = components["schemas"]["CollectionPoint"];
export type PriceSource = components["schemas"]["PriceSource"];
export type DeliveryOption = components["schemas"]["DeliveryOption"];
export type Coordinates = components["schemas"]["Coordinates"];
export type Zone = components["schemas"]["Zone"];
export type FreshnessEntry = components["schemas"]["FreshnessEntry"];
export type PlaceServices = components["schemas"]["PlaceServices"];
export type QuoteRequest = components["schemas"]["QuoteRequest"];
export type Quote = components["schemas"]["Quote"];
export type SubmissionTarget = components["schemas"]["SubmissionTarget"];
export type SubmissionOperation = components["schemas"]["SubmissionOperation"];
export type SubmissionStatus = components["schemas"]["SubmissionStatus"];
export type SubmissionCreateRequest = components["schemas"]["SubmissionCreateRequest"];
export type ProviderSubmissionRequest = components["schemas"]["ProviderSubmissionRequest"];
export type Submission = components["schemas"]["Submission"];
export type SubmissionDetail = components["schemas"]["SubmissionDetail"];
export type ModeratorReviewRequest = components["schemas"]["ModeratorReviewRequest"];
export type ModeratorRejectRequest = components["schemas"]["ModeratorRejectRequest"];
export type RateRemovalRequest = components["schemas"]["RateRemovalRequest"];
export type ChangeLogEntry = components["schemas"]["ChangeLogEntry"];
export type ProviderAccount = components["schemas"]["ProviderAccount"];
export type ProviderMeResponse = components["schemas"]["ProviderMeResponse"];
export type ProviderBookingStatus = components["schemas"]["ProviderBookingStatus"];
export type ProviderBookingSummary = components["schemas"]["ProviderBookingSummary"];
export type ProviderBookingDetail = components["schemas"]["ProviderBookingDetail"];
export type ProviderBookingRejectRequest = components["schemas"]["ProviderBookingRejectRequest"];
export type ProviderBookingEventRequest = components["schemas"]["ProviderBookingEventRequest"];
export type ReferenceExport = components["schemas"]["ReferenceExport"];
export type ListedNames = components["schemas"]["ListedNames"];
export type ListedPrice = components["schemas"]["ListedPrice"];
export type Directory = components["schemas"]["Directory"];
export type TownDetails = components["schemas"]["TownDetails"];
export type TransporterDetails = components["schemas"]["TransporterDetails"];
export type PriceReport = components["schemas"]["PriceReport"];
export type PriceReportReason = components["schemas"]["PriceReportReason"];
export type EmptySearch = components["schemas"]["EmptySearch"];
export type DeliveryRequest = components["schemas"]["DeliveryRequest"];
export type Delivery = components["schemas"]["Delivery"];
export type TrackingStatus = components["schemas"]["TrackingStatus"];
export type TrackingEvent = components["schemas"]["TrackingEvent"];
export type TrackingEventCreateRequest = components["schemas"]["TrackingEventCreateRequest"];
export type TrackingResponse = components["schemas"]["TrackingResponse"];

export interface Provider {
  id: string;
  name: string;
  type: ProviderType;
  /** Asserted, not measured; omit when there is no basis for a value (ADR 0021). */
  reliability_score?: number;
  /** Package types the provider refuses (ADR 0037). */
  not_accepted?: readonly string[];
  /** Package types the provider says it takes. A type in neither list is unknown (ADR 0043). */
  accepted?: readonly string[];
  /** Package types it takes only if the sender does something first. */
  accepted_with_conditions?: readonly ParcelCondition[];
  max_size?: string;
}

export interface Rate {
  provider_id: string;
  origin_zone_id: string;
  destination_zone_id: string;
  base_cost_kes: number;
  cost_per_kg_kes: number;
  est_time: string;
  max_weight_kg?: number;
  collection_type: CollectionType;
  /** Left out, the shop takes the parcel to the provider (ADR 0036). */
  drop_off_type?: DropOffType;
  source: string;
  /** The day the price was last checked against its source (ADR 0039). */
  checked_on?: string;
}

export type QuoteOption = components["schemas"]["Price"];
