# Status

*Last updated 22 December 2026*

The API is live, and a shop can get prices, book and track with it. One thing holds it back:
most transporters never see the booking.

## Working now

- **Places.** Search about 575 pickup points in 378 towns.
- **Prices.** Real prices on about 1,930 routes from Posta, Easy Coach, ENA Coach, ParcelGrid,
  G4S and Mash Poa. You can send from any place in 98 towns, and each quote says which office takes
  the parcel.
- **One call for a whole town.** Send the customer's town and get every transporter that serves it,
  with every place where the customer can collect.
- **Riders who come to the shop.** Their prices count only from the exact place, not the whole town.
- **What a transporter refuses.** Send what is in the parcel, and transporters known to refuse it
  are left out. The list has no refusals yet.
- **Your own data.** The code runs with your own places, transporters and prices, using your own IDs.
- **Heavier parcels.** Prices go up to 50 kg for Posta and most G4S routes, 20 kg for Mash Poa, 19 kg
  for ENA Coach and 15 kg for ParcelGrid. Easy Coach lists no limit.
- **Booking and tracking.** Book a quote, get a tracking ID, and record each step. Only
  the shop or the transporter can change a delivery.
- **Suggestions.** Anyone can add or correct a price, place, transporter or type of transport on
  the [website](https://itafika-tuu.pages.dev/contribute/), without an account.
- **Review.** Suggestions wait on a private page until a reviewer approves them.
- **Provider API.** A transporter with its own system can answer bookings and update tracking.

## Not good enough yet

- **Many smaller towns can receive but not send.** About 280 have no price for sending. Another 56
  can send only to Nairobi, Mombasa and Kisumu.
- **There is no door delivery.** Every price so far is for collecting at an office.
- **Most transporters have no price.** About 345 are listed, and six have prices. There are no
  matatu or boda prices yet.
- **Bookings don't reach most transporters.** Unless a transporter uses the provider API, the shop
  has to contact it and record the answer.
- **Reliability scores are opinions.** Nothing measures them yet
  ([ADR 0021](decisions/0021-reliability-score-is-asserted-not-measured.md)).

## Next

1. **More prices.** More places to send to from smaller towns, and matatu parcel desks.
2. **Booking links.** A private link for each booking, so a transporter can accept it on a phone
   without an account ([ADR 0028](decisions/0028-no-public-accounts.md)).

## Later

- A direct connection to a courier that has its own system. The code is ready for one, but none is
  connected
- Reliability measured from real deliveries

Other countries, and an app for riders, aren't planned.
