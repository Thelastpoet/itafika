# Status

*Last updated 22 December 2026*

The API is live, and a shop can get prices, book and track with it. Two things hold it back:
many towns can't send yet, and most transporters never see the booking.

## Working now

- **Places.** Search about 490 pickup points in 375 towns.
- **Prices.** Real prices on about 1,480 routes from Posta, Easy Coach, ENA Coach and ParcelGrid. You
  can send from any place in 36 towns, and each quote says which office takes the parcel.
- **Heavier parcels.** Posta takes up to 50 kg, ENA Coach 19 kg and ParcelGrid 15 kg. Easy Coach
  lists no limit.
- **Booking and tracking.** Book a quote, get a tracking ID, and record each step. Only
  the shop or the transporter can change a delivery.
- **Suggestions.** Anyone can add or correct a price, place, transporter or type of transport on
  the [website](https://itafika-tuu.pages.dev/contribute/), without an account.
- **Review.** Suggestions wait on a private page until a reviewer approves them.
- **Provider API.** A transporter with its own system can answer bookings and update tracking.

## Not good enough yet

- **Many towns can receive but not send.** Posta and ParcelGrid prices are only from Nairobi. The bus
  companies cover Mombasa, the Rift Valley and western Kenya, so Nyeri, Meru, Thika, Embu and
  Malindi can't send yet.
- **There is no door delivery.** Every price so far is for collecting at an office.
- **Most transporters have no price.** About 345 are listed, and four have prices. There are no
  matatu or boda prices yet.
- **Bookings don't reach most transporters.** Unless a transporter uses the provider API, the shop
  has to contact it and record the answer.
- **Reliability scores are opinions.** Nothing measures them yet
  ([ADR 0021](decisions/0021-reliability-score-is-asserted-not-measured.md)).

## Next

1. **More prices.** Towns that can't send yet, and matatu parcel desks.
2. **Booking links.** A private link for each booking, so a transporter can accept it on a phone
   without an account ([ADR 0028](decisions/0028-no-public-accounts.md)).

## Later

- A direct connection to a courier that has its own system
- Reliability measured from real deliveries

Other countries, and an app for riders, aren't planned.
