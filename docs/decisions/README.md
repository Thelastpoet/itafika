# Decisions

Each record here explains one decision: what the problem was, what we chose, and what we turned
down. Read them to find out why Itafika works the way it does. For what it does today, read
[how it works](../how-it-works.md).

| # | Decision | Status |
|---|-------|--------|
| [0001](0001-language-and-stack.md) | Use TypeScript and Cloudflare Workers | Accepted |
| [0002](0002-spec-first-monorepo.md) | Keep the API contract and the code in one repository | Partly replaced by 0023 |
| [0003](0003-datastore.md) | Use Cloudflare D1 as the database | Partly replaced by 0023 |
| [0004](0004-license.md) | Use the MIT License | Accepted |
| [0006](0006-rename-shipments-to-deliveries.md) | Say "delivery", not "shipment" | Accepted |
| [0007](0007-clarify-phase1-validation-and-reserved-fields.md) | Make the contract match what the API does | Accepted |
| [0008](0008-expose-dataset-freshness.md) | Show when each town was last updated | Partly replaced by 0039 |
| [0009](0009-define-worker-boundaries.md) | Give each Worker file one job | Accepted |
| [0010](0010-clarify-adapter-contract-vs-phase1-integration.md) | Say which parts of the adapter contract are in use | Accepted |
| [0011](0011-require-freshness-for-every-town.md) | Every town has an "updated" date | Accepted |
| [0012](0012-add-manual-tracking-event-updates.md) | Let a shop update tracking by hand | Partly replaced by 0033 |
| [0013](0013-wire-worker-to-adapter-runtime.md) | Get every quote through an adapter | Accepted |
| [0014](0014-route-booking-through-adapter-runtime.md) | Book through an adapter | Accepted |
| [0015](0015-tracking-update-model.md) | Keep one tracking history | Accepted |
| [0016](0016-surface-collection-point-and-type-on-quotes.md) | Say where the parcel is collected | Accepted |
| [0017](0017-add-delivery-options-discovery-surface.md) | Let shops see who serves a town | Accepted |
| [0018](0018-capture-delivery-instructions-and-collection-identity.md) | Store who collects the parcel | Replaced by 0025 |
| [0019](0019-transport-modes-as-a-registry.md) | Keep types of transport as data | Accepted |
| [0020](0020-non-developer-data-contribution-via-form-to-pr.md) | Turn a web form into pull requests | Replaced by 0023 |
| [0021](0021-reliability-score-is-asserted-not-measured.md) | A reliability score is an opinion until we can measure it | Accepted |
| [0022](0022-itafika-builds-the-provider-supply-layer.md) | Give transporters without software a way in | Accepted |
| [0023](0023-data-lives-in-d1-not-git.md) | Keep the data in the database, not in Git | Partly replaced by 0030 |
| [0024](0024-data-classification-and-protection.md) | Separate delivery facts from booking records | Partly replaced by 0025 and 0030 |
| [0025](0025-delivery-orchestration-boundary.md) | Customers' details stay with the shop | Accepted |
| [0026](0026-provider-answers-pending-bookings.md) | One status rule, and only the provider answers a pending booking | Accepted |
| [0027](0027-no-automatic-confirmation.md) | Itafika never confirms a booking on a provider's behalf | Accepted |
| [0028](0028-no-public-accounts.md) | The site has no public accounts | Accepted |
| [0029](0029-review-behind-cloudflare-access.md) | Cloudflare Access protects the review page | Accepted |
| [0030](0030-code-is-open-data-is-not.md) | The code is open source; the data is not | Accepted |
| [0031](0031-prices-start-from-a-town.md) | A price counts for the whole town it starts in | Partly replaced by 0035 and 0036 |
| [0032](0032-quotes-name-the-drop-off-place.md) | A quote says where to take the parcel | Accepted |
| [0033](0033-tracking-updates-need-a-key.md) | Tracking updates need a key from the booking | Accepted |
| [0034](0034-a-price-for-each-weight.md) | A route can have a price for each weight | Accepted |
| [0035](0035-one-call-for-the-whole-town.md) | One call returns every option in the customer's town | Accepted |
| [0036](0036-who-brings-the-parcel.md) | A price says who brings the parcel to the transporter | Accepted |
| [0037](0037-what-a-transporter-refuses.md) | A transporter can list what it refuses to carry | Accepted |
| [0038](0038-live-adapters-are-registered-in-code.md) | Transporters with their own system are listed in one file | Accepted |
| [0039](0039-every-quote-says-where-its-price-is-from.md) | Every quote says where its price is from | Accepted |
| [0040](0040-a-reviewer-can-remove-a-price.md) | A reviewer can remove a price | Accepted |
| [0041](0041-office-and-door-prices-on-one-route.md) | Office and door prices on one route | Accepted |
| [0042](0042-how-to-reach-an-office.md) | How to reach an office | Accepted |
| [0043](0043-accepted-refused-or-unknown.md) | Accepted, accepted with conditions, refused or unknown | Accepted |
| [0044](0044-a-directory-without-prices.md) | A directory without prices | Accepted |
| [0045](0045-learn-from-empty-searches-and-wrong-prices.md) | Learn from empty searches and wrong prices | Accepted |
| [0046](0046-look-at-prices-without-a-quote.md) | Look at prices without a quote | Accepted |

There is no 0005.

## Add one

Add a record when you change `spec/`, or make a choice that someone will later question. Copy the
shape of a recent one: context, decision, rejected options, consequences. Keep it under a page.

Don't change an accepted decision. Write a new record, and mark the old one as replaced. You can
fix its wording.
