# Add Itafika to your checkout

Your shop asks Itafika for delivery options, shows them to the customer, books the one they pick
and follows the parcel. It takes four calls.

[`examples/simple-shop`](../examples/simple-shop) is a script that makes the same calls.

## Before you start

- The address is `https://itafika-tuu.pages.dev`. You don't need a key or an account.
- **Call it from your server, not from the customer's browser.** Browsers block calls from other
  websites to this API.
- One internet address can look up 120 prices a minute. All your customers share that limit if
  your shop runs on one server.
- [Check what works today](status.md). Prices cover light parcels only.

## 1. Find the customer's place

Itafika uses places such as offices and stages instead of street addresses. Search by name:

```bash
curl "https://itafika-tuu.pages.dev/v1/zones/search?q=Nakuru"
```

```json
{
  "zones": [
    { "id": "ZONE_NAKURU_CBD_01", "name": "Nakuru Post Office", "type": "cbd_hub", "town": "Nakuru", "county": "Nakuru" }
  ]
}
```

Let the customer pick one, and keep its `id`. A town can have several places, and each transporter
serves its own. For your own starting place, use any place in your town: you get every price that
starts in that town. To see who serves a customer's town, call `/v1/options`:

```bash
curl "https://itafika-tuu.pages.dev/v1/options?origin_zone_id=ZONE_NBI_CBD_01&destination_town=Nakuru"
```

It needs no weight. Its prices are only a starting point, so get the real one in the next step.

## 2. Show the options

Send where the parcel starts, where it goes and its weight:

```bash
curl -X POST https://itafika-tuu.pages.dev/v1/quotes \
  -H 'content-type: application/json' \
  -d '{"origin_zone_id":"ZONE_NBI_CBD_01","destination_zone_id":"ZONE_NAKURU_CBD_01","package_weight_kg":2.5}'
```

```json
{
  "origin_zone_id": "ZONE_NBI_CBD_01",
  "destination_zone_id": "ZONE_NAKURU_CBD_01",
  "quotes": [
    {
      "quote_id": "qt_3eb593ca03cd42dcaa570780",
      "provider_type": "national_courier",
      "provider_name": "Posta Kenya (EMS)",
      "estimated_cost_kes": 320,
      "estimated_time": "within 24 hours",
      "drop_off_point": { "zone_id": "ZONE_NAIROBI_CBD_01", "name": "Nairobi GPO (Post Office)", "town": "Nairobi" },
      "collection_type": "office_pickup",
      "collection_point": { "zone_id": "ZONE_NAKURU_CBD_01", "name": "Nakuru Post Office", "town": "Nakuru" }
    }
  ]
}
```

The cheapest option comes first.

| Field | Meaning |
|---|---|
| `quote_id` | Use this to book. It lasts 24 hours. |
| `provider_type` | The type of transport, such as `bus`. `/v1/modes` has the names to show. |
| `provider_name` | The transporter's name. |
| `estimated_cost_kes` | The price in shillings, with the weight rounded up to a whole kilogram. |
| `estimated_time` | How long it takes, as text to show the customer. |
| `drop_off_point` | Where you take the parcel. It is in your town, but may not be the place you sent. |
| `collection_type` | `office_pickup` if the customer collects it, or `door_delivery`. |
| `collection_point` | Where the customer collects it. |
| `reliability_score` | From 0 to 1, and often missing. It is someone's opinion, not a measurement. |

An empty `quotes` list means no transporter has a price for that route and weight. Tell the
customer, and offer another way to deliver.

## 3. Book

When the customer pays, send the quote they picked and your own order number:

```bash
curl -X POST https://itafika-tuu.pages.dev/v1/deliveries \
  -H 'content-type: application/json' \
  -d '{
    "quote_id": "qt_3eb593ca03cd42dcaa570780",
    "shop_order_ref": "ORDER-12345",
    "shop_handoff_url": "https://shop.example.com/delivery-handoff/ORDER-12345"
  }'
```

```json
{
  "tracking_id": "trk_85ddbd2f2a6b492b9db48f8eb2515ce4",
  "update_key": "key_...",
  "status": "booking_requested",
  "quote": { "quote_id": "qt_3eb593ca03cd42dcaa570780", "provider_name": "Posta Kenya (EMS)", "...": "..." },
  "shop_order_ref": "ORDER-12345",
  "shop_handoff_url": "https://shop.example.com/delivery-handoff/ORDER-12345",
  "created_at": "2026-12-22T07:52:36.261Z"
}
```

Save both of these with the order:

- `tracking_id` shows where the parcel is. You can give it to the customer.
- `update_key` lets you change the delivery's status. Keep it on your server. It is shown only
  once, and we can't recover it.

A quote can be booked once. Don't send customers' names, phone numbers or addresses. If the
transporter needs them, put them on a page you control and send its link as `shop_handoff_url`,
which is optional.

### Then contact the transporter

**For most transporters, booking here does not tell them about the parcel.** Contact them
yourself, then record the answer:

```bash
curl -X POST https://itafika-tuu.pages.dev/v1/deliveries/trk_85ddbd2f2a6b492b9db48f8eb2515ce4/events \
  -H 'authorization: Bearer YOUR_UPDATE_KEY' \
  -H 'content-type: application/json' \
  -d '{"status":"booking_confirmed"}'
```

Send `delivery_cancelled` if they say no.

A transporter that uses the [provider API](provider-api.md) gets the booking and answers it
directly. Until it does, updates from you return `409`. If it doesn't answer within 24 hours, the
booking is cancelled and you can get a new quote.

## 4. Track

```bash
curl https://itafika-tuu.pages.dev/v1/deliveries/trk_85ddbd2f2a6b492b9db48f8eb2515ce4/track
```

```json
{
  "tracking_id": "trk_85ddbd2f2a6b492b9db48f8eb2515ce4",
  "status": "booking_requested",
  "history": [
    { "status": "booking_requested", "at": "2026-12-22T07:52:36.261Z" }
  ]
}
```

Add later steps with the same `/events` call. A parcel can skip steps but never go back, and it
can be cancelled only before it is picked up.

| Status | Meaning |
|---|---|
| `booking_requested` | You booked, and the transporter hasn't agreed yet. |
| `booking_confirmed` | The transporter agreed. |
| `package_picked` | The transporter has the parcel. |
| `in_transit` | It is on the way. |
| `at_sorting_hub` | It is at a sorting or transfer point. |
| `ready_for_pickup` | The customer can collect it. |
| `delivered` | The customer has it. |
| `delivery_cancelled` | The booking was cancelled. |

## Errors

Errors look like this:

```json
{ "error": { "code": "invalid_request", "message": "quote_id must be a valid quote identifier" } }
```

| Status | `error.code` | What to do |
|---|---|---|
| `400` | `invalid_request` | Fix the request. The message says what is wrong. |
| `401` | `unauthorized` | Send the `update_key` you got when you booked this delivery. |
| `404` | `not_found` | The place or tracking ID is unknown, or the quote is unknown, expired or already booked. Get a new quote. |
| `409` | `invalid_task_state` | The transporter hasn't answered the booking yet. |
| `409` | `invalid_status_transition` | That status can't follow the current one. |
| `429` | `rate_limited` | Too many lookups. Wait a minute. |

## Using the data

Looking up prices is free, including for a business. You may not copy the price list or resell it.
See the [data terms](../DATA-TERMS.md).

Every field is in [`spec/openapi.yaml`](../spec/openapi.yaml).
