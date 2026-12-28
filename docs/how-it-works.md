# How it works

Itafika is one Cloudflare Worker with a D1 database. The Worker answers the API and serves the
contribution and review pages.

```
Shop ───────────── /v1/* ──────────┐
                                   ├──► Worker ──► D1 (prices, places, deliveries)
Website ── /contribute, /v1/* ─────┤       │
                                   │       └────► R2 (private daily backup)
Reviewer ── Cloudflare Access ─────┘
                 /review
```

The website forwards the contribution pages to the Worker, so visitors stay on one address. It
builds its route, town, transporter and seller pages from the API, and keeps each one for up to an
hour.

## Getting a price

1. The shop sends its place, the customer's town or place, and a weight to `POST /v1/quotes`.
2. The Worker reads the prices between the two towns.
3. Each transporter's adapter works out its prices, or returns nothing if it doesn't serve the
   route or the parcel is too heavy. One that takes more than 5 seconds is left out.
4. The options come back with the cheapest first. Each one is saved for 24 hours so that it can
   be booked.

A price from an office or stage counts for every shop in that town, because the shop takes the
parcel there. A rider who comes to the shop is priced only from the exact place. In the same way,
the customer can collect anywhere in their town, but door delivery is only to the exact place sent.
A shop can ask for the door prices in a whole town, and each one then names the place it is for.

Prices come from the database unless the transporter has its own system. To connect one, write its
adapter and add it to `packages/worker/src/providers.ts`
([adapter contract](../spec/adapter-contract.md)).

A route can have a price for each weight, such as up to 7 kg and up to 10 kg. The parcel gets the
lowest limit that takes it.

Each option says where its price is from and when it was last checked.

The price is the base cost plus the cost per kilogram, with the weight rounded up to a whole
kilogram and the total rounded to the nearest KES 10.

`GET /v1/options` answers an earlier question: who delivers to this town at all? It needs no
weight, and its prices are only a starting point.

`GET /v1/directory` lists towns, offices and transporters, without prices. The website's town and
transporter pages come from it.

## A seller's link

A seller's link looks like `/from/nakuru/2kg`. The town and weight are in the address, so there is
no account and nothing to save. The customer chooses a town, and the page gets its prices from
`GET /v1/prices`. The link never expires, and it shows the prices we have now.

The website passes the customer's internet address to the Worker, so these pages count towards the
[limit](#limits) on looking up prices.

## Booking

`POST /v1/deliveries` turns a quote into a delivery. It returns a tracking ID, which anyone can use
to follow the parcel, and an update key, which only the shop has. A quote can be booked once.
What happens next depends on the transporter:

- **It uses the [provider API](provider-api.md).** The booking waits for its answer. After 24
  hours without one, the booking is cancelled.
- **It has its own adapter.** The booking goes to its system. If the system doesn't take it, nothing
  is booked and the shop can try again.
- **Neither.** Nobody is contacted. The shop asks the transporter itself, then records the
  answer. The booking stays `booking_requested` until then.

## Tracking

The shop needs its update key to add a status. Each status change is added to the delivery's history and never edited. The latest one is the
current status.

```
booking_requested ─► booking_confirmed ─► package_picked ─► in_transit
                                              ─► at_sorting_hub ─► ready_for_pickup ─► delivered
```

A parcel can skip steps but never go back. A booking can become `delivery_cancelled` only before
the parcel is picked up. Nothing follows `delivered` or `delivery_cancelled`.

## Adding and reviewing data

1. Someone sends a price, place, transporter or type of transport on the website. It is saved as a
   suggestion and doesn't change anything yet.
2. The reviewer opens `/review`. Cloudflare Access emails them a code, and the Worker checks for
   itself that Access let them in.
3. If they approve it, the change goes live and the old and new values are kept in a change log.
   If they reject it, they give a reason.
4. They can also remove a listed price that is wrong or no longer offered. The change log keeps it.
5. They can see which prices people say are wrong, and which searches found nothing.

## Limits

| What | Limit for one internet address |
|------|--------------------------------|
| Looking up prices (`/v1/quotes`, `/v1/prices`, `/v1/options`, `/v1/listed-price`) | 120 a minute |
| Sending suggestions, and reporting wrong prices | 20 a minute |

## What is stored, and for how long

A job runs every day at 02:10 UTC. It backs up the prices and places, then cleans up.

| Data | Kept |
|------|------|
| Places, transporters, prices and the change log | For good |
| Quotes nobody booked | 7 days |
| Deliveries and tracking history | For good. They hold the shop's order reference, not customer details |
| Reports of wrong prices and searches with no price | 365 days. They hold nothing about the person |
| Rejected suggestions | 365 days after the decision |
| Approved suggestions | The contents and the sender's name are removed after 365 days. The change log stays |
| Tokens of transporters that were switched off | 90 days |

The database still has columns for names and phone numbers from an early version. Bookings no
longer fill them, and the daily job empties them once a delivery ends.
