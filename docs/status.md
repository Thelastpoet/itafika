# Status

*Last updated 28 December 2026*

Itafika is an open-source API that gives a shop every way to send a parcel in one call. The
customer picks one, and the shop books it. The code works, and it is live at
`https://itafika-tuu.pages.dev`. Use it with our data, or run it with your own.

## What the code does

- **Every option for a town.** Send the customer's town and the parcel's weight. You get every
  transporter with a price, cheapest first, and every place where the customer can collect.
- **Any type of transport.** Boda, matatu, bus, courier, or one you add yourself without changing
  the code.
- **Office collection and door delivery.** The customer collects the parcel, or it goes to their
  exact place. A transporter can have a price for each.
- **Drop-off and pickup.** You take the parcel to the transporter, or they come to your shop.
- **A price for each weight.** A route can have different prices for light and heavy parcels.
- **Where each price is from.** Every option names its source, the day it was last checked and the
  heaviest parcel it covers.
- **Compare and share.** Anyone can compare prices between two towns on the website, see the
  offices and share the result as a link.
- **A link for sellers.** A seller chooses a town and a usual parcel weight on
  [For sellers](https://itafika-tuu.pages.dev/sellers) and sends the link to customers. Each
  customer chooses their own town and sees the prices. There are no accounts, and nothing is saved.
- **Pages for routes, towns and transporters.** The website has a page for each route with three or
  more transporters, for each town and for each transporter with prices.
- **How to reach an office.** Its phone number, hours and directions, when we know them.
- **Accepted and refused parcels.** Say what is in the parcel, and transporters that refuse it are
  left out. If we don't know, we say so.
- **What is missing or wrong.** Reviewers see the searches that found no price, and the prices that
  people say are wrong.
- **Booking and tracking.** Book an option, get a tracking ID, and record each step. Only the shop
  or the transporter can change a delivery.
- **Transporters' own systems.** A transporter can answer bookings through the
  [provider API](provider-api.md), or a developer can connect its system with an
  [adapter](../spec/adapter-contract.md).
- **Your own data.** Load your own places, transporters and prices, with your own IDs. The
  [data format](../spec/data/SCHEMA.md) is five lists.
- **Suggestions and review.** Anyone can send a price or a place without an account. Nothing
  changes until a reviewer approves it. A reviewer can also remove a price.

## What the code can't do yet

- **Tracking from a transporter's own system.** An adapter can get prices and send bookings, but
  Itafika doesn't ask it where a parcel is.
- **Prices within one town on the website.** It compares prices only between two different towns.

The [roadmap](roadmap.md) says what comes next. Other countries, and an app for riders, aren't
planned.

## The data we provide

This is a starting set, so that a shop can try Itafika without collecting prices first. It is
separate from the code, and it grows as people
[add prices](https://itafika-tuu.pages.dev/contribute/).

| What | How much |
|------|----------|
| Places | About 575, in 378 towns |
| Transporters | About 345 listed, six with prices: Posta, Easy Coach, ENA Coach, ParcelGrid, G4S and Mash East Africa |
| Routes with a price | About 1,930 |
| Towns you can send from | 98. From 56 of them, only to Nairobi, Mombasa and Kisumu |
| Heaviest parcel | 50 kg with Posta and on most G4S routes, 20 kg with Mash East Africa, 19 kg with ENA Coach, 15 kg with ParcelGrid. Easy Coach lists no limit |

Every price has a source. So far, they are all for parcels that the customer collects from an
office. There are no boda or matatu prices yet. We have the hours, phone number
or directions of 73 offices, and something about what four of the six transporters carry.
