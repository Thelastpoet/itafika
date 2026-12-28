# Data format

Itafika's data is five lists: places (`zones`), transporters (`providers`), types of transport
(`modes`), prices (`rates`), and when each town was last checked (`freshness`). The files here are
a small sample. The real lists are in the database and aren't published (ADR 0030).

## `zones.csv`: locations

Every place where a parcel can be sent from or collected.

| Column | Type | Notes |
|--------|------|-------|
| `id` | string | A unique ID. Format: `ZONE_<TOWN>_<KIND>_<number>`, e.g. `ZONE_NAKURU_CBD_01`. Once assigned, it is never changed. In your own copy, use any letters, numbers, `-` and `_`, up to 100 characters. |
| `name` | string | Name of the place, e.g. `RNG Plaza`, `Nyeri Main Stage`. |
| `type` | enum | `cbd_hub`, `stage`, or `residential_area`. |
| `town` | string | Town or city, e.g. `Nairobi`, `Nyeri`. |
| `county` | string | The county the zone is in. |
| `lat` | number | Latitude (optional for stages). |
| `lng` | number | Longitude (optional for stages). |
| `directions` | string | **Optional.** How to find it, e.g. `Ground floor, opposite the bus park` (ADR 0042). |
| `phone` | string | **Optional.** The office's own number, as ten digits starting with 0. Never a personal one. |
| `hours` | string | **Optional.** When it is open, e.g. `Mon-Fri 8:00-17:00, Sat 9:00-13:00`. |
| `directions_checked_on`, `phone_checked_on`, `hours_checked_on` | date | **Optional.** `YYYY-MM-DD`, the day that detail was last checked. |

**ID rules for Itafika's own list:** for TOWN, use the town's name in capitals without spaces, e.g. `NAKURU` or `ATHIRIVER`. For KIND, use `CBD`, `STG` (stage), or `RES` (residential). The number has 2 to 6 digits; places added through the website get a random 6-digit one, so two people never pick the same ID. The first zones used short codes (`ZONE_NBI_CBD_01`) or `ZONE_<TOWN>_MAIN`; those that remain keep their IDs.

## `providers.csv`: providers

| Column | Type | Notes |
|--------|------|-------|
| `id` | string | Unique ID, e.g. `mololine`, `g4s`. |
| `name` | string | Name shown to customers, e.g. `Mololine Sacco`. |
| `type` | string | Transport mode ID (from `modes.csv`), e.g. `matatu_sacco`. |
| `reliability_score` | number | **Optional.** From 0 to 1. It is an opinion, so leave it blank if unsure (ADR 0021). |
| `not_accepted` | string | **Optional.** What it refuses to carry, separated by `;`, e.g. `electronics;liquids`. Blank means we don't know (ADR 0037). |
| `accepted` | string | **Optional.** What it says it carries, separated by `;`. A type in none of the lists is unknown (ADR 0043). |
| `accepted_with_conditions` | string | **Optional.** What it carries only if the sender does something first, e.g. `fragile:Pack it in a box;liquids:Declare them`. A type can be in only one list. |
| `max_size` | string | **Optional.** The largest parcel, in its own words, e.g. `60 × 40 × 40 cm`. |

## `modes.csv`: transport modes

The ways a parcel can travel. A new one can be added without changing the code.

| Column | Type | Notes |
|--------|------|-------|
| `id` | string | Unique ID, e.g. `shuttle`. Used in `providers.csv`. |
| `label` | string | Name shown to customers, e.g. `Shuttle`. |
| `description` | string | A short description of the mode. |
| `source` | string | How it is known. |

The sample has `boda_rider`, `matatu_sacco`, `bus`, `national_courier`, `shuttle`, `taxi`, and `cargo_truck`.

## `rates.csv`: the price list

One row for each transporter, start, destination, weight limit and `collection_type`. An office price
and a door price can share a route (ADR 0041).

| Column | Type | Notes |
|--------|------|-------|
| `provider_id` | string | The ID of the provider. |
| `origin_zone_id` | string | The office that takes the parcel in. Quotes show it to the shop. Shops anywhere in the same town get this price. For `shop_pickup`, the exact place where the parcel is fetched. |
| `destination_zone_id` | string | Where the parcel ends. For `office_pickup`, customers anywhere in the same town are offered it. For `door_delivery`, only that place. |
| `base_cost_kes` | integer | Starting price in KES. |
| `cost_per_kg_kes` | integer | Extra cost for every kg. Use `0` for flat-rate. |
| `est_time` | string | How long it takes, e.g. `45 mins`, `3 hours`, `next day`. |
| `max_weight_kg` | number | The heaviest parcel at this price. Leave blank if there's no limit. |
| `collection_type` | enum | `office_pickup` or `door_delivery`. |
| `drop_off_type` | enum | **Optional.** `office_drop_off` if the shop takes the parcel to them, or `shop_pickup` if they come for it. Blank means `office_drop_off` (ADR 0036). |
| `source` | string | How the price is known, e.g. `Asked at the Nyeri stage, December 2026`. Quotes show it, so leave out private details (ADR 0039). |
| `checked_on` | date | **Optional.** `YYYY-MM-DD`, the day the price was last checked against its source. If it is blank and the source has `read YYYY-MM-DD`, that date is used. |

**How prices are calculated:** `Total Cost = base_cost + (weight rounded up to a whole kg * cost_per_kg)`, rounded to the nearest 10 KES.

**Which row is used:** the one with the lowest `max_weight_kg` that still takes the parcel, for each
`collection_type`.

## `freshness.csv`: when each town was last checked

| Column | Type | Notes |
|--------|------|-------|
| `town` | string | A town from `zones.csv`. One row for each town. |
| `last_updated` | date | `YYYY-MM-DD`. In D1, approving a zone or a rate into the town updates it. |

## Rules

- **Every price has a source.** If it is an estimate, say so.
- **Every town in `zones.csv` is also in `freshness.csv`.**
- **An ID is never changed or used again.**
- **Each direction has its own row.** A to B can cost more than B to A.
