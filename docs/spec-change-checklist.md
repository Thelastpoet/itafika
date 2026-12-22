# API change checklist

Use this when you change `spec/openapi.yaml`, `spec/adapter-contract.md` or `spec/data/SCHEMA.md`.

## Before you start

- [ ] Someone using the API would notice the change. If not, it doesn't belong in `spec/`.
- [ ] It only adds something. If it would break a shop, look for another way first. If there is
      none, it needs a steward's approval and a plan for moving shops over
      ([how decisions are made](../GOVERNANCE.md)).

## Make the change

- [ ] Change the file in `spec/`.
- [ ] Add a [decision record](decisions/README.md) that says why.
- [ ] If you changed `openapi.yaml`, run `pnpm gen:types`.
- [ ] Change the code and the tests to match.
- [ ] Update the [integration guide](integration-guide.md) or [provider API](provider-api.md) if
      their readers are affected, and [status](status.md) if something is newly ready.

## Before you merge

- [ ] `pnpm typecheck` and `pnpm test` pass.
- [ ] The examples in the docs still give the answers shown.
