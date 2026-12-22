# Status

*Last updated 22 December 2026*

The API is live, and a shop can get prices, book and track with it. Two things hold it back:
prices cover only light parcels, and most transporters never see the booking.

## Working now

- **Places.** Search about 490 pickup points in 375 towns.
- **Prices.** About 1,480 real prices from Posta, Easy Coach, ENA Coach and ParcelGrid. You can send
  from 36 towns.
- **Booking and tracking.** Book a quote, get a tracking ID, and record each step.
- **Suggestions.** Anyone can add or correct a price, place, transporter or type of transport on
  the [website](https://itafika-tuu.pages.dev/contribute/), without an account.
- **Review.** Suggestions wait on a private page until a reviewer approves them.
- **Provider API.** A transporter with its own system can answer bookings and update tracking.

## Not good enough yet

- **Only light parcels have prices.** The limit is 5 kg for Posta, 7 kg for Easy Coach and ENA Coach,
  and 2 kg for ParcelGrid. Heavier parcels get no options.
- **Many towns can receive but not send.** Posta and ParcelGrid prices are only from Nairobi. The bus
  companies cover Mombasa, the Rift Valley and western Kenya, so Nyeri, Meru, Thika, Embu and
  Malindi can't send yet.
- **A shop must pick the right starting place.** Prices are tied to one place in each town, not to
  the whole town.
- **There is no door delivery.** Every price so far is for collecting at an office.
- **Most transporters have no price.** About 345 are listed, and four have prices. There are no
  matatu or boda prices yet.
- **Bookings don't reach most transporters.** Unless a transporter uses the provider API, the shop
  has to contact it and record the answer.
- **Tracking updates have no sign-in.** Anyone who has a tracking ID can add an update
  ([ADR 0012](decisions/0012-add-manual-tracking-event-updates.md)).
- **Reliability scores are opinions.** Nothing measures them yet
  ([ADR 0021](decisions/0021-reliability-score-is-asserted-not-measured.md)).

## Next

1. **More prices.** Heavier parcels, towns that can't send yet, and matatu parcel desks.
2. **Booking links.** A private link for each booking, so a transporter can accept it on a phone
   without an account ([ADR 0028](decisions/0028-no-public-accounts.md)).
3. **Sign-in for tracking updates,** so that only the shop or the transporter can change a
   delivery.

## Later

- A direct connection to a courier that has its own system
- Reliability measured from real deliveries

Other countries, and an app for riders, aren't planned.
