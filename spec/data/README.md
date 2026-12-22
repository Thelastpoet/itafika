# Itafika Open Dataset

This folder defines the seed and public snapshot format for Itafika reference data:
zones, providers, modes, routes, rates, and freshness. See [`SCHEMA.md`](SCHEMA.md)
for details on the format.

ADR 0023 makes D1 the operational source of truth for reference data. These CSV files
remain useful as seed data, examples, and generated public export snapshots.

| File | What's in it |
|------|------|
| `zones.csv` | Locations such as CBD hubs, stages, and estates |
| `providers.csv` | List of providers and their reliability |
| `modes.csv` | Transport modes a provider can belong to |
| `rates.csv` | Price list: provider × origin × destination |
| `freshness.csv` | When data for each town was last updated |

## Where the current data comes from

Every row was read from the source itself on 2026-12-22.

| Data | Source |
|------|--------|
| Posta Kenya (EMS) prices from Nairobi to its post offices | [Posta's domestic tariff](https://posta.co.ke/wp-content/uploads/2025/04/DOMESTIC-RATES-FROM-NAIROBI-TO-ALL-REGION.pdf), 0 to 5 kg |
| Easy Coach prices to and from Nairobi | [Easy Coach courier tariff](https://easycoachkenya.com/parcel), 0 to 7 kg |
| ParcelGrid prices from Nairobi | [ParcelGrid sample rates](https://escrowcourier.com/guides/courier-charges-kenya), 0 to 2 kg |
| Transporters | [Communications Authority register of licensed courier operators](https://www.ca.go.ke/licensee-register), October 2026 |

- Prices cover the lightest weight band only, because `rates.csv` holds one price per route.
- Easy Coach publishes one tariff for all its branches but no branch list. Its rows cover the towns that are both on its booking page and on a [third-party branch list](https://www.businessthisday.com/2023/01/31/easy-coach-contacts/).
- 39 names in the register could not be read reliably and were left out.
- Transport types come from the transporter's name. Correct them where they are wrong.

**The most helpful thing you can do is add prices for the transporters that have none.** Say how you found each price (e.g. `called-sacco-desk`) and update `freshness.csv`. Every town listed in `zones.csv` must have a row in `freshness.csv`.

Before opening a PR, run:

```bash
pnpm data:validate
```

For a step-by-step guide, see [docs/contribute-data.md](../../docs/contribute-data.md).
