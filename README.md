# Church Cards

Contact cards, attendance, visits and door-to-door outreach for churches, on the web, iPhone and Android. The name is a placeholder.

- **Cards** for people and houses, with fields you choose and control over who sees each one
- **Attendance** by tapping names, with regulars first, and a list of who has been away
- **Visits:** who is visiting whom, the shortest route, and events in your own calendar
- **Outings:** houses mark themselves as you walk, with or without a signal
- **Roles** that the database enforces, so volunteers see only what they need
- **Assistants:** Claude can spot who is drifting away, book visits and write surveys without ever seeing a name

[Host it](docs/hosting.md) · [How it is designed](docs/design.md) · [What is built and what is left](docs/plan.md)

## Working on it

Needs Node 22.18 or later, and Postgres 16 with PostGIS on `localhost`, with a superuser `postgres` whose password is `postgres`.

```sh
npm install
npx playwright install chromium   # for the browser tests
npm run demo                      # everything, with a made-up church, at localhost:3000
```

| | |
|---|---|
| `npm run check` | Formatting, lint rules, unused code and types |
| `npm run fix` | Fixes formatting and what it can of the lint rules |
| `npm test` | Permissions, server, app and browser tests |
| `npm run demo` and `EXPO_PUBLIC_SERVER=http://localhost:3000 npm start -w app` | The app, reloading as you edit |

`design/` holds the clickable design. Edit `src/`, then run `python3 build.py`.

[Contributing](CONTRIBUTING.md) · [Reporting a security problem](SECURITY.md)

MIT licensed. Addresses come from Overture Maps, and street maps from OpenStreetMap through OpenFreeMap.
