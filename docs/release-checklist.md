# Release checklist

Use this before you put a new version online. [How to deploy](deploy-worker.md) has the commands.

## Check

- [ ] `pnpm data:validate`, `pnpm typecheck` and `pnpm test` pass.
- [ ] `spec/data/` is still only a sample.
- [ ] No passwords, tokens or private lists are in the change.
- [ ] [`status.md`](status.md) is still true.

## Put it online

- [ ] If there is a new migration, back up the live database, then apply it.
- [ ] Build the pages, then deploy the Worker.

## Check it live

- [ ] A price lookup works.
- [ ] A [seller's link](https://itafika-tuu.pages.dev/sellers) opens, and choosing a town shows prices.
- [ ] The contribution form on the website opens and lists places.
- [ ] `/review` asks you to sign in.

## Before you give a transporter access

- [ ] Registration with the Office of the Data Protection Commissioner is done, or you have
      written down why it isn't needed.
- [ ] Bookings still store the shop's order reference and no customer details.
- [ ] The maintainer has agreed in writing.
