# Itafika product roadmap

Start with a question anyone can ask. How can I send this parcel, what will it cost and
where will it arrive? Keep the same quote API available to shops throughout.
Each stage says how far along it is. See [status](status.md) for everything that works today.

## 1. Compare and share

**Now:** the website does this. The pilot is still to do.

Use the public homepage in the separate itafika-tuu repository. Let anyone enter two
towns and a weight, compare estimates, inspect the handoff offices and share a fresh
search through a link or WhatsApp. Keep checkout as a developer demo. Never include
quote IDs, customer information or private order references in a shared link.

Pilot with social sellers, occasional senders and phone-order businesses such as spare
parts shops and agrovets. Ask each to quote a real parcel and share the options with
the recipient. Check the estimate against the counter price. Prioritise missing routes,
ambiguous office names and incorrect charges before adding features.

## 2. Build a reliable directory

**Now:** the pages, sources, restrictions, corrections and reports are built. Most offices still
need a phone number and opening hours, and there are no boda, matatu or door prices yet.

Show price sources, dates checked, weight bands, dimensions and parcel restrictions.
Distinguish unknown restrictions from explicit acceptance. Support correcting and
retiring rates. Verify branches, directions, contacts and opening hours with operators.
Recruit bus desks and matatu SACCOs to maintain listings. Add boda and door prices
only where supported by evidence. Allow office and door prices on the same route.

Publish searchable town, transporter, pickup point, route and comparison pages where
the information is useful. Measure searches without results and reports of stale data.
Verify reverse routes independently before recommending them for returns.

## 3. Help repeat senders and businesses

**Now:** the reusable seller link is live. Nothing else here is built. Use what sellers say about
the link to choose what comes next.

Try saved origins, frequent routes, reusable seller links and printable quotes first.
Pilot a dispatch log for documents, repairs, wholesale orders and interbranch transfers.
Add return and exchange instructions, expense reports and team access where repeat use
justifies them. Test willingness to pay for business tools while keeping basic lookup free.

## 4. Reach other platforms

**Now:** not started.

Start with an embeddable calculator and WooCommerce integration. Offer the same lookup
to POS, marketplace, order and SACCO software. Test WhatsApp bots, read-only MCP tools,
and English and Swahili chat or voice lookup. Require every channel to show the same
estimate, collection details and uncertainty as the website. Explore white-label tools,
commercial API plans and aggregate market reports subject to data rights and privacy.

## 5. Coordinate deliveries with partners

**Now:** the API can book and track, but no transporter's own system is connected. Nothing more
starts before the clarification below.

Before promoting real bookings, payments or dispatch, seek written clarification from
the Communications Authority of Kenya on the proposed workflow and get local advice
on licensing, data handling and operator responsibilities. Record what is confirmed.
Review the existing delivery endpoints as part of this work. A booking request alone
does not establish that a carrier received or accepted a parcel.

Pilot one operator with explicit acceptance, cancellation, tracking updates and
support for failed handoffs. Integrate existing systems first. Offer a simple provider
dashboard to desks without software. Evaluate payment collection and commissions
only after reconciliation, refunds and responsibility for loss are defined.

## 6. Test connected journeys and freight

**Now:** not started.

Test a single corridor with a local pickup, intercity leg and final delivery. Verify
cutoffs, transfer fees, custody and failed connections before quoting a combined trip.
Assess rider dispatch separately. Explore freight and agricultural transport with
operators who can price volume, vehicle capacity, handling and perishability.
