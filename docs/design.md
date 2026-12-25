# Database and permissions design

The schema is [`db/schema.sql`](../db/schema.sql) and the permission tests are [`db/test.sql`](../db/test.sql).

## How it fits together

- **House** and **Person** are separate cards. `residence` links them, so a house can hold several people and keeps its history when someone moves.
- **Fields** are how cards are customized. Phone, email and birthday are ordinary fields added when a church signs up, so a church can rename, hide or archive any of them. Only name, status and address are built in.
- **Gatherings** record attendance. Gatherings with the same name form a series, which is how the list knows who the regulars are.
- **Outings** cover door-to-door work: a list of houses, volunteers, an optional survey and default answers. Setting "Handed out: this book" once on the outing applies it to every house visited.
- **Visits** are created by the phone. An empty result means the house was marked automatically and nobody tapped anything.
- **Assignments** give a visitation worker access to one person until the visit is completed.

## Who can do what

One user can hold several roles. Removing a role takes effect on the next request.

| | Pastor | Admin | Visitation | Attendance | Outreach |
|---|---|---|---|---|---|
| People | All | All | Assigned only | Names, on the attendance list | None |
| Custom fields | All | Unless pastor-only | If the field allows it | None | Houses and visits only, if the field allows it |
| Addresses | All | All | Assigned, unless hidden | None | Houses on the current outing |
| Pastoral notes | Read and write | None | Can add, cannot read | None | None |
| Attendance | All | All | None | Within a day of the gathering | None |
| Change someone's status | Yes | Yes | No | No | No |
| Give out roles | Yes | No | No | No | No |
| View the access log | Yes | No | No | No | No |

Rules worth knowing:

- **Two roles never combine to reveal more.** Someone who does both attendance and visitation still sees phone numbers only for people assigned to them.
- **Hidden addresses** are visible to the pastor and admins on the card, but never on a map, route or meeting-place search.
- **"Skip, already connected"** tells a volunteer nothing about who lives there. Hiding an address also turns this off, so that house looks like any other.
- **"Do not return"** flags the house immediately. After 7 days, any contacts and answers there are deleted. The wait allows for a mistaken tap.
- **A contact's name** cannot be saved without recorded consent.
- **Contacts** are deleted after 12 months without activity. Each church can change this.

## How access is enforced

Postgres row-level security applies the rules, so a bug in a screen or an API route cannot skip them. Every table also has a rule keeping it inside one church, and links between tables include the church, so a card cannot point at another church's data.

The database cannot handle these, so the app must:

- **Verify the login** before setting the user and church for a request. Everything else depends on this. People sign in with an emailed code. Each request then carries a token in a header, and the API ignores cookies, so another website cannot act for someone.
- **Log opened cards and houses, imports and exports** to `access_log`. The database logs assistant use itself, but not ordinary reads.
- **Erase outing data from the phone** when the outing ends. The server cannot reach a phone that is offline.
- **Track GPS only during an outing,** and send the houses visited, never the trail. There is no table for a trail.

**The host's own access:** whoever runs the server can technically read the data. The plan is no staff screen for browsing churches, logged database access, and encrypted disks and backups. End-to-end encryption would go further, but it would break search, maps and alerts, and a lost key would mean lost records.

## How features use it

| Feature | Source |
|---|---|
| Attendance list, regulars first | `roster()` |
| Haven't been here in a while | `absentee` view, with a snooze date per person |
| Church map and visitation route | `mapped_person` view, which leaves out hidden addresses |
| Meeting place closest to everyone | PostGIS `st_geometricmedian` over `mapped_person` (straight-line distance) |
| Volunteer's map | `outing_map()` |
| What an assistant can use | `ai_people()`, `ai_attendance()`, `ai_travel()`, `ai_book()`, `ai_suggest()`, `ai_surveys()`, `ai_save_survey()` |
| Expiry and deletion | `purge()`, run daily by the server |

## API and MCP

People use the app through its screens or through an assistant such as Claude. They share one database, which decides who can do what, but not one set of functions.

```
screens   -> API: actions -> `app` login \
                                           Postgres
assistant -> MCP: tools   -> `ai` login  /
```

Each action is defined once in TypeScript: its name, its input, and a function that runs it. The API exposes every action. Assistants get separate tools, so a new action is private until someone writes a tool for it.

### Tickets instead of names

An assistant sees a ticket such as `P3f9a0c21b7de` in place of a person. It can reason about tickets and hand them back, but it cannot turn one into a name.

1. The assistant reads patterns: "P3f9a0c21b7de came most weeks, now about half, last here 4 weeks ago."
2. It suggests a visit and gives the ticket back with a reason.
3. The database looks up the person and saves the suggestion. The assistant only gets a link.
4. The pastor opens the link, sees the real name and address, and approves or dismisses it.

The MCP server uses its own database login, `ai`. That login cannot read any table and can call only the handful of functions made for it, so a bug in the MCP server cannot leak a name.

| MCP tool | The assistant sees | The user sees |
|---|---|---|
| `list_people` | Ticket, status, weeks away, how often they came in the last 13 weeks and the 13 before, whether someone is already on it | |
| `attendance_totals` | People per week, blank under 5 | |
| `travel_times` | Rough minutes between tickets | |
| `book_visits` | That it worked | The visit in their app and calendar |
| `list_surveys`, `save_survey` | The questions and choices, never an answer | The survey, ready to pick for an outing |
| `show_people` | A link | The real cards |
| `suggest` a visit, route or meeting place | A link | Real cards, a real map, and an approve button |

Never available to an assistant, even as a ticket: notes, card fields, survey answers, addresses, contacts from outreach, roles, exports and deletion.

Rules worth knowing:

- **Off by default.** Only a pastor can turn it on. Only pastors and admins can connect an assistant.
- **Anyone can be left out** with `hide_from_ai` on their card.
- **Tickets differ per user and change daily,** so they cannot be used to follow someone over time.
- **An assistant can only change the user's own visits and the wording of surveys.** It never sees survey answers, and cannot remove a choice or change a question's kind, so past answers stay intact. Anything else is a suggestion until the user taps approve in the app.
- **Every use is logged,** and the pastor can see it.
- **The pastor can see the app as any other role,** and sees exactly what that role would. The database applies it, not the screens.
- **Regular alerts do not need an assistant.** "Away 3 weeks" is built into the app. An assistant adds the less obvious patterns.

### Scheduling visits

The assistant can plan and book a whole day itself, using tool calls:

1. The user says "fill Thursday afternoon with visits." The assistant checks the user's calendar for free time.
2. `list_people` shows who is due a visit. `travel_times` gives rough minutes between them, in steps of 5.
3. The assistant picks the order and times and calls `book_visits` with tickets.
4. Our server adds each visit to the user's calendar directly. The assistant is only told that it worked.

The assistant can book only the user's own visits, and booking again moves one. Asking someone else to visit still goes through `suggest` and needs approval. If any ticket is wrong, nothing is booked.

Steps of 5 minutes cover about 2 miles, which is enough to group visits but not enough to find a house. Within a town the order hardly matters, and the app's route screen can work out the exact one. Hidden addresses never appear in travel times.

**Calendars:** Google gets a direct connection, so visits show up right away. Apple and Outlook start with a private feed they check on their own schedule. Events show the real name and address. If a user lets an assistant read their calendar, that is their choice, and the setup screen says so in one line.

### Showing names in the chat

`show_people`, `suggest`, `book_visits` and `save_survey` return a link, which works in any assistant. In Claude they also open a panel beside the chat, using the MCP Apps extension. The panel holds a frame of our own website, where the user signs in once with an emailed code. Names go straight from our server to that frame, so they never pass through the assistant's company. An assistant that does not allow the frame gets a button that opens the website instead.

This has been tested with an MCP client, but not yet inside Claude itself.

### What this cannot protect

- **Names the user types into the chat.** The app's own search is the private way to look someone up.
- **An assistant with its own browser,** if the user signs in to the app there.
- **A calendar the assistant can read.** Booked visits show names there.
- **Email the assistant can read.** Our emails must never contain a name.

## Left out for now

- Assistant access for visitation workers and volunteers, and outing or survey totals over MCP
- Choosing which church an assistant works with, for someone who leads more than one
- Logins for ordinary members or children
- Names collected door-to-door
- Invitations, notifications and texting
- Merging duplicate cards

## Biggest open risk

Automatic marking needs a map point for every house before the outing starts. The addresses come from Overture Maps. Free US address data exists (National Address Database, OpenAddresses, Overture Maps), but coverage varies by county. Check a church's town before promising this feature there. Tapping houses by hand works either way.

## Running the tests

See the [README](../README.md#working-on-it).
