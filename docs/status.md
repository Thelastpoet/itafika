# Project Status

This project is currently being built as a delivery orchestration API/control plane for ecommerce checkout.

This page shows what is currently working and what is still being built. Use it together with these other docs:

- `README.md`: high-level overview.
- `docs/Itafika-Concept-Doc.md`: long-term vision.
- `docs/next-phase.md`: what we are working on next.
- `spec/`: the technical rules and data format.

## What works now

Phase 1 and the Phase 2 code are in place:

- **Project structure:** An organized code repository.
- **Core engine:** The code that calculates delivery options and prices.
- **API:** A working version of the API on Cloudflare.
- **Adapters:** Examples of how to connect to delivery providers.
- **Database:** Tools to manage and search our data.
- **Validation:** Automated checks to make sure our data is correct.
- **Testing:** Automated tests to ensure everything works as expected.
- **Live API:** A version of the API you can try right now.
- **Shop example:** A simple example of an online shop using Itafika.
- **Portal:** Public pages to suggest data, which need no account, and one private page to review suggestions (ADR 0028).

## What the API can do today

The API supports these actions:

- List all locations (`zones`) and search for them by name.
- See when each town's data was last updated.
- Browse different delivery modes and options for each town.
- Get delivery quotes (prices and times).
- Create delivery orchestration state from a selected quote and get a tracking ID.
- Track a parcel and see its history.
- Add manual updates to a delivery.
- Take suggested data changes, and let moderators approve or reject them.
- Let invited providers suggest their own prices, answer bookings, and update tracking.
- Export the reference data for anyone to use.

Current behavior is simple:

- Quotes come from the data we've already added to the system.
- Quotes are valid for 24 hours.
- You can only book a quote once.
- Tracking uses one status flow across providers.
- Shops keep customer, order and contact data. Itafika stores only the shop's order reference and optional handoff link (ADR 0025); contact fields sent with a booking are ignored.
- A provider with an API token has 24 hours to answer a booking. A booking with any other provider stays requested until the shop records the answer.

## What is still being improved

Some parts of the project are just starting out:

- **Price freshness:** Prices come from the community-maintained dataset. Keeping them fresh is community work: checking prices, updating them, and recording a source for every one.
- **Tracking updates:** Tracking works through booking events, manual updates, and updates from providers through the API. Anyone with a tracking ID can add a manual update, because that route has no sign-in yet (ADR 0012).
- **Data coverage:** Prices so far come from the lists that Posta, Easy Coach and ParcelGrid publish, and cover only their lightest weight band. Most licensed transporters are listed without a price.

## What is planned for the future

These are big features we want to add as the project grows:

- Live connections to couriers that have their own systems.
- Automatic background tasks (like checking for tracking updates).
- Better tools for handling complicated delivery steps and retries.

## Live API

The live API is running here:

`https://itafika-api.emcie4.workers.dev`

If you want to run it on your own computer or deploy it yourself, see [`docs/deploy-worker.md`](deploy-worker.md).

## What we are working on right now

Now we are focused on:

- **Adding more data:** Replacing test prices with real ones and adding more towns.
- **Booking links:** A private link for each booking, so a provider can answer it without an account (ADR 0028).

## How to contribute

If you are helping out, use these labels so everyone knows what to expect:

- `Working now`
- `Partly ready`
- `Rules set, but not yet built`
- `Planned`
