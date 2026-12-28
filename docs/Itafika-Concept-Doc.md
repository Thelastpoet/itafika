# What Itafika is for

## The problem

There are many ways to send a parcel in Kenya: a boda rider, a matatu SACCO's parcel desk, a bus
company, Posta, a courier. Each has its own prices and its own offices. Most share them by phone,
at a counter or in a PDF.

So every online shop has to work out delivery alone. Most settle for one or two couriers and
leave out buses and matatus, which are often cheaper.

Addresses are a problem too. Many parcels go to a stage or an office in town, and the customer
collects them there. Software built around street addresses doesn't handle that well.

## What Itafika does

Itafika collects those prices and places once, and gives every shop the same simple way to ask:
how can this parcel get from here to there, and what does it cost?

A shop calls the API at checkout. The customer sees the options, picks one, and the shop books it
and follows it with a tracking ID.

Without a shop website, people can use Itafika's own. A sender compares prices and shares them. A
seller on WhatsApp or Instagram sends customers one link where they see the price to their town.

## Who does what

| | Looks after |
|---|---|
| The shop | The customer, the order, the payment and contact details |
| The transporter | Carrying the parcel and handing it over |
| Itafika | Prices, places, the booking's status and tracking |

Itafika doesn't carry parcels, take payments or store customers' names and phone numbers.

## Where the prices come from

Prices come from published price lists and from people who use these services. Anyone can add or
correct one on the [website](https://itafika-tuu.pages.dev/contribute/) without an account. Each
price records how the person knows it, and a reviewer checks it before it goes live.

## What we hold to

- **No made-up answers.** If we don't know a price, the API returns nothing. A booking is
  confirmed only when someone reports that the transporter agreed.
- **Every price has a source.** An estimate is fine if it says it's an estimate.
- **No favourites.** Options are sorted by price. A shop can sort or hide them as it likes.
- **Open code, private list.** Anyone can run or change the code. Prices are free to look up, but
  the full list isn't published ([ADR 0030](decisions/0030-code-is-open-data-is-not.md)).

## Where it's going

1. **Prices people can rely on.** More routes, more transporters and more weights, kept up to date.
2. **Bookings that reach the transporter.** Today a shop still has to contact most transporters
   itself. A private link for each booking would let them accept it on a phone.
3. **Reliability from real deliveries.** Once enough parcels have been tracked, show which
   transporters deliver on time.

[Status](status.md) says how far along each of these is.
