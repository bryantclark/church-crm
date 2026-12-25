# What is built, and what is left

| Folder | What it is |
|---|---|
| `db/` | Postgres 16 + PostGIS schema, permissions and tests |
| `server/` | TypeScript. Sign-in, the shared actions, the API and the MCP server, in one process |
| `app/` | Expo. One codebase for iPhone, Android and the website |
| `e2e/` | Tests that use the whole app in a browser, and a demo church |

Built: cards and fields, attendance, follow up, visits, calendars, maps, routes, meeting places, outings, roles, the access log, spreadsheet import, export, assistants, and hosting.

## How it is checked

- The database's own permission tests.
- Every action, called through the API as every role.
- A test that reads everything an assistant receives from a church full of known names, phones and addresses, and fails if any appear.
- The website, used in a real browser, including an outing with the signal lost partway or the app opened again without one.
- The hosting guide, followed from start to finish: set up, update, go back to a copy, and move to a new server. It runs on both Intel and ARM.

## Still needs a person

- Walk an outing with a real iPhone and a real Android phone. Marking was tuned on simulated walks only.
- Connect it to Claude, and open the names panel there.
- Connect a Google Calendar.
- Put the phone apps in the App Store and Google Play.
