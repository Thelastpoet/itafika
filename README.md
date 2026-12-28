# Itafika

Itafika helps people compare parcel delivery prices in Kenya. Senders, sellers and online shops
can check who serves a route, what a parcel may cost and where to drop it off and collect it.
The same API supports checkout and other tools.

*Itafika* is Swahili for "it will arrive".

- Website: <https://itafika-tuu.pages.dev>
- For sellers: [make a link](https://itafika-tuu.pages.dev/sellers) where customers see the price to
  their town
- API: `https://itafika-tuu.pages.dev/v1`
- [What works today, and what doesn't](docs/status.md)
- [Product roadmap](docs/roadmap.md)

## Try it

No key or account is needed.

```bash
curl -X POST https://itafika-tuu.pages.dev/v1/quotes \
  -H 'content-type: application/json' \
  -d '{"origin_zone_id":"ZONE_NBI_CBD_01","destination_town":"Nakuru","package_weight_kg":2.5}'
```

```json
{
  "origin_zone_id": "ZONE_NBI_CBD_01",
  "destination_town": "Nakuru",
  "quotes": [
    {
      "quote_id": "qt_877c0c7b8e2f4c78b0e65ae9",
      "provider_type": "national_courier",
      "provider_name": "Posta Kenya (EMS)",
      "estimated_cost_kes": 320,
      "estimated_time": "within 24 hours",
      "drop_off_type": "office_drop_off",
      "drop_off_point": {
        "zone_id": "ZONE_NAIROBI_CBD_01",
        "name": "Nairobi GPO (Post Office)",
        "town": "Nairobi"
      },
      "collection_type": "office_pickup",
      "collection_point": {
        "zone_id": "ZONE_NAKURU_CBD_01",
        "name": "Nakuru Post Office",
        "town": "Nakuru"
      },
      "collection_points": [
        {
          "zone_id": "ZONE_NAKURU_CBD_01",
          "name": "Nakuru Post Office",
          "town": "Nakuru"
        }
      ]
    }
  ]
}
```

To add it to a shop, follow the [integration guide](docs/integration-guide.md).

## Endpoints

| Method | Path | What it does |
|--------|------|--------------|
| `GET` | `/v1/zones` | List places |
| `GET` | `/v1/zones/search?q=` | Find a place by name |
| `GET` | `/v1/modes` | List types of transport |
| `GET` | `/v1/freshness` | See when each town was last updated |
| `GET` | `/v1/options` | See who delivers to a town, before you know the weight |
| `POST` | `/v1/quotes` | Get prices between two places |
| `GET` | `/v1/prices` | Look at prices without making a quote |
| `POST` | `/v1/quotes/{quote_id}/reports` | Say that a price is wrong |
| `GET` | `/v1/directory` | List towns and transporters, without prices |
| `POST` | `/v1/deliveries` | Book a quote and get a tracking ID |
| `GET` | `/v1/deliveries/{tracking_id}/track` | Get a delivery's status and history |
| `POST` | `/v1/deliveries/{tracking_id}/events` | Update a delivery's status |
| `POST` | `/v1/submissions` | Suggest a price, place, transporter or type of transport |

Transporters with their own system can also use the [provider API](docs/provider-api.md). Every
endpoint and field is in [`spec/openapi.yaml`](spec/openapi.yaml).

## Run it on your computer

You need Node.js 22.19 or newer, and pnpm.

```bash
pnpm install
pnpm --filter @itafika/worker db:migrate:local
pnpm --filter @itafika/worker db:seed:local
pnpm dev
```

The API and the contribution pages are then at `http://localhost:8787`, with a small sample of
real prices. To put your own copy online, see [how to deploy](docs/deploy-worker.md).

## What's in this repository

| Folder | What's in it |
|--------|--------------|
| `spec/` | The API contract, the adapter contract, and the data format with a sample |
| `packages/core/` | Price calculation and tracking rules |
| `packages/adapters/` | The code that asks each transporter for a price |
| `packages/worker/` | The API, on Cloudflare Workers |
| `apps/portal/` | The contribution pages and the review page |
| `examples/` | A sample shop checkout |
| `docs/` | Guides and [decisions](docs/decisions/README.md) |

The website is kept in a separate, private repository.

## Read more

- [What Itafika is for](docs/Itafika-Concept-Doc.md)
- [How it works](docs/how-it-works.md)
- [How to contribute](CONTRIBUTING.md). To add a price you know, use the
  [form](https://itafika-tuu.pages.dev/contribute/). You don't need an account.
- [How decisions are made](GOVERNANCE.md)

## Licence

The code is under the [MIT License](LICENSE), so you can use it for anything, including a
business.

The data is not open source. You can look prices up for free, but you may not copy the list or
resell it. See the [data terms](DATA-TERMS.md).
