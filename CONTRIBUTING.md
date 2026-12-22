# Contributing

## Add a price or a place

This helps most, and you don't need to write code. Use the
[form on the website](https://itafika-tuu.pages.dev/contribute/). [How to help with delivery
data](docs/contribute-data.md) explains what to add.

Please don't send prices in a pull request. The real list isn't kept in this repository, and
[`spec/data/`](spec/data/) is only a sample.

## Change the code

1. Get it running with the [README](README.md#run-it-on-your-computer).
2. Read [how it works](docs/how-it-works.md) and the
   [engineering principles](docs/engineering-principles.md).
3. For anything large, open an issue first so we can agree on the approach.
4. Make the change, with a test for the behaviour you changed.
5. Run the checks:

   ```bash
   pnpm data:validate
   pnpm typecheck
   pnpm test
   ```

6. Open a pull request that says what changed and why.

### If you change the API

Shops depend on `/v1`, so the contract changes before the code does. Follow the
[API change checklist](docs/spec-change-checklist.md).

### If you connect a transporter

A transporter with only a price list needs no code. Add its prices on the website. To connect one
that has its own system, read the [adapter contract](spec/adapter-contract.md).

## Licence

By sending code, you agree to share it under the [MIT License](LICENSE). Data you send on the
website is covered by the [data terms](DATA-TERMS.md).

## Questions

[Open an issue](https://github.com/Thelastpoet/itafika/issues). Be kind: many people here know
delivery well and have never written code.
