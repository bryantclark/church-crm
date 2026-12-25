# Changing the database

Churches already run on `schema.sql`, so never edit it. Add a file here instead, numbered so it runs after the others, such as `001-pets.sql`. New databases run `schema.sql` and then every file here. Existing ones run whatever they are missing, when they are next updated.

- Each file runs once, all or nothing. Never edit one that has been released.
- Old and new versions of the app overlap for a moment, so add things first and remove them in a later release.
- A new table needs `church_id`, row-level security, policies, and `grant ... to app`. `db/test.sh` fails without row-level security.
- Replace a function with `create or replace function`. Changing its arguments makes a new function, which needs its own grant.
