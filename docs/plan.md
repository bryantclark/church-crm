# Build plan

Build all of it, then test and fix it as a whole. The order below only reflects what depends on what.

## Parts

| Folder | What it is |
|---|---|
| `db/` | Postgres 16 + PostGIS schema, permissions and tests |
| `server/` | TypeScript. Sign-in, the shared actions, the API and the MCP server, in one process |
| `app/` | Expo. One codebase for iPhone, Android and the website |

A church can host it with one Docker Compose file. The hosted version runs the same code.

## Order

1. **Server base:** sign-in by emailed code, picking a church, and one transaction per request that sets the user and church.
2. **Actions:** cards, fields, attendance, follow up, visits, outings, roles and the access log, each defined once.
3. **MCP server:** `list_people`, `attendance_totals`, `travel_times`, `book_visits` and `suggest`, connected through standard OAuth sign-in. Trial the names panel in Claude here, before building screens around it.
4. **App:** every screen in the design, plus a page to review an assistant's suggestions.
5. **Maps:** street map, address lookup, house points for a chosen area, walking routes and meeting places.
6. **Scheduling:** a direct Google Calendar connection, and a private feed for Apple and Outlook.
7. **Outings:** automatic marking by GPS, offline use, upload when the signal returns, and erasing the phone's copy when the outing ends.
8. **Moving in and out:** spreadsheet import and full export.
9. **Hosting:** Docker Compose, nightly cleanup, backups and a setup guide.

## Done means

- The permission checks pass, and run on every change.
- Each action is tested through the API as every role.
- A test reads everything MCP returns for a church full of known names, phones and addresses, and fails if any of them appear.
- An outing works from start to finish with the network off.
- A new person can host it by following the guide.
- An outing has been walked with a real iPhone and a real Android phone. This needs a person.
