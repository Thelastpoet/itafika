# Adapter contract

An adapter is a small piece of code that lets Itafika ask one transporter for prices and send it
bookings. The API calls "provider" what the website calls a transporter.

**You only need a new adapter for a transporter with its own system.** A transporter with a price
list is already covered by the static adapter, which reads prices from the database. Add its prices
on the [website](https://itafika-tuu.pages.dev/contribute/).

An adapter in any language must do what this page says. The TypeScript version is in
[`packages/adapters/src/types.ts`](../packages/adapters/src/types.ts).

## What is in use today

| Method | Used by | Today |
|--------|---------|-------|
| `quote()` | `POST /v1/quotes` | In use |
| `book()` | `POST /v1/deliveries` | In use, unless the transporter answers through the [provider API](../docs/provider-api.md) |
| `coverage()` | `GET /v1/options` | In use |
| `track()` | Nothing yet | Defined only. Tracking comes from the shop or the provider API |

The Worker uses the static adapter for every transporter. It has no way yet to choose a different
one, so the first live adapter also needs a change in `packages/worker/src/quote-service.ts`,
`options-service.ts` and `delivery-service.ts`.

## The interface

```typescript
interface LogisticsProviderInterface {
  readonly info: ProviderInfo;

  /** The price for a route, or null if the transporter doesn't serve it. */
  quote(request: QuoteRequest): Promise<ProviderQuote | null>;

  /** Sends the booking. Returns the transporter's reference and the first status. */
  book(order: BookingOrder): Promise<BookingResult>;

  /** The current status, as one of Itafika's statuses. Optional. */
  track?(providerRef: string): Promise<TrackingStatus>;

  /** Where the transporter hands over parcels in a town. Optional; without it, the
      transporter doesn't appear in GET /v1/options. */
  coverage?(query: CoverageQuery): Promise<ProviderCoverage[]>;
}
```

### Types

```typescript
interface ProviderInfo {
  id: string;                 // never changes, e.g. "mololine"
  name: string;               // shown to customers, e.g. "Mololine Sacco"
  type: ProviderType;         // an id from GET /v1/modes, e.g. "matatu_sacco"
  reliability_score?: number; // 0 to 1; an opinion, so leave it out if unsure (ADR 0021)
}

interface ProviderQuote {
  estimated_cost_kes: number;            // a whole number
  estimated_time: string;                // e.g. "45 mins", "next day"
  reliability_score?: number;            // replaces the one in ProviderInfo
  drop_off_point?: CollectionPoint;      // where the shop takes the parcel (ADR 0032)
  collection_type: CollectionType;       // office_pickup or door_delivery (ADR 0016)
  collection_point?: CollectionPoint;    // for office_pickup, where to collect
}

interface BookingOrder {
  quote_id: string;
  origin_zone_id: string;
  destination_zone_id: string;
  shop_order_ref: string;                // the shop's own order number
  shop_handoff_url?: string;             // a page the shop controls, with the customer's details
}

interface BookingResult {
  provider_ref: string;                  // the transporter's own booking number
  status: TrackingStatus;
}

interface CoverageQuery {
  origin_zone_id: string;
  destination_town: string;
}

interface ProviderCoverage {
  collection_type: CollectionType;
  collection_points: CollectionPoint[];
  from_cost_kes?: number;                // a starting price
}
```

The other types are in [`openapi.yaml`](openapi.yaml).

## Rules

1. **Return `null` for a route or weight the transporter doesn't take.** Never guess a price.
2. **Use Itafika's statuses.** Skip any that the transporter doesn't have. Don't invent new ones.
3. **Return `booking_requested` until the transporter has agreed.** Never confirm for it (ADR 0027).
4. **Don't fail when the transporter's system is down.** Use stored prices or return `null`.
5. **Never ask the shop for customers' details.** Pass on `shop_order_ref` and `shop_handoff_url`.
6. **Keep keys out of the code.** Read them from the Worker's secrets.

## Write one

1. Start from
   [`static-adapter.ts`](../packages/adapters/src/static-adapter.ts).
2. Write `quote()` and `book()`, then `coverage()` if you can.
3. Test it with `describeAdapterConformance()` from `@itafika/adapters/conformance`, which checks
   the shape of your answers and that you return `null` for a route you don't serve.
   [`conformance.test.ts`](../packages/adapters/tests/conformance.test.ts) shows how.
4. Open a pull request. Say which routes it covers and how you know the prices are right.
