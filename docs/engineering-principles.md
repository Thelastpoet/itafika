# Engineering principles

## The API contract comes first

`spec/openapi.yaml` says what the API does. Change it before the code, then run `pnpm gen:types`
so the code is checked against it.

## Keep each part to its job

| Part | Its job |
|------|---------|
| `spec/` | What shops, transporters and other programs can rely on |
| `packages/core` | Price and tracking rules that more than one part uses |
| `packages/adapters` | Getting an answer from a transporter |
| `packages/worker` | Handling requests, storing data, limits and access |
| `apps/portal` | The contribution and review pages |

Changing how a price is calculated shouldn't mean changing the tracking code.

## Put facts in the database and rules in the code

A new town, price, transporter or type of transport is data, so adding one must never need a code
change. The list of tracking statuses is a rule that the code depends on, so it stays in the code.

Never treat one transporter specially inside the code.

## Don't guess

If something isn't known, leave it out. Return no price instead of a likely one, and don't say a
booking is confirmed until someone has confirmed it.

## Store as little as possible

Customers' names, phone numbers and addresses stay with the shop. If a new feature seems to need
them, find another way first.

## Keep it simple

Build what is needed now. Prefer clear code to clever code, and don't add a package for something
small.

## Test what matters

Test the rules people depend on: prices, statuses, who can see what, and what gets deleted. Don't
write tests only to raise a number.

## Keep the docs true

Update the docs in the same change as the code. If something becomes ready or stops working,
update [`status.md`](status.md). Write short, plain sentences.

## Write down big decisions

If someone will later ask why it works this way, add a [decision record](decisions/README.md).
