# Sample data

This is a small sample of real rows, for development and tests. Itafika's full lists are not
published: you can look prices up through the API, under the [data terms](../../DATA-TERMS.md).
See [`SCHEMA.md`](SCHEMA.md) for the format.

| File | What's in it |
|------|------|
| `zones.csv` | Locations such as CBD hubs, stages, and estates |
| `providers.csv` | List of providers and their reliability |
| `modes.csv` | Transport modes a provider can belong to |
| `rates.csv` | Price list: provider × origin × destination |
| `freshness.csv` | When data for each town was last updated |

The prices were read on 2026-12-22 from
[Posta's domestic tariff](https://posta.co.ke/wp-content/uploads/2025/04/DOMESTIC-RATES-FROM-NAIROBI-TO-ALL-REGION.pdf)
and [Easy Coach's courier tariff](https://easycoachkenya.com/parcel).

To load your own lists instead, put files with the same names in a private folder and set
`ITAFIKA_DATA_DIR` to it. To check them:

```bash
pnpm data:validate
```
