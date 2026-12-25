# Contributing

Thanks for helping. Fixes, ideas and bug reports are all welcome.

**Never post real people's information.** That covers issues, pull requests, screenshots, tests and spreadsheets. Use the made-up church from `npm run demo`.

## Before you start

- **Small fix:** open a pull request.
- **New feature or a big change:** open an issue first, so nobody builds something that won't be merged.
- **Security problem:** don't open an issue. Follow [SECURITY.md](SECURITY.md).

The [README](README.md#working-on-it) covers setup. [docs/design.md](docs/design.md) explains how it is designed and why.

## Pull requests

1. Fork the repository and make a branch.
2. Keep it to one change, and say what it does and why.
3. Run `npm run fix`, `npm run check` and `npm test`. GitHub runs the last two again, and they have to pass.

Only @bryantclark merges, and changes go in as one commit each.

## Rules for the code

- **Clean and concise.** Prefer less code, and match what is around it.
- **The database decides who sees what.** A change to who can see or edit something belongs in the database, with a test in `db/test.sql`.
- **Never edit `db/schema.sql`.** Churches already run on it. Add a file to `db/updates` instead, as [its guide](db/updates/README.md) explains.
- **Assistants never receive anything that identifies a person.** That includes names, addresses, phone numbers, notes and answers. Test anything new that an assistant can use in `server/test/mcp.test.ts`.
- **Fixing a bug?** Add a test that fails without your fix.
- **Plain words on screen.** Write for a volunteer who has never seen the app.

You are responsible for everything you submit, including code an AI wrote. Your contribution is shared under the [MIT license](LICENSE).

Be kind. Comments that aren't will be removed.
