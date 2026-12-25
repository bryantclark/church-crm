#!/bin/sh
# Creates an up-to-date database and its three logins. Needs a Postgres superuser: db/create.sh [name]
set -e
cd "$(dirname "$0")"
name=${1:-church_cards}
createdb "$name"
# Every database on a server shares its logins, so creating two at once has to take turns.
psql -q -v ON_ERROR_STOP=1 -d "$name" -f - <<END
begin;
lock table pg_authid;
do \$\$
declare login text;
begin
  foreach login in array '{app,ai,auth}'::text[] loop
    if not exists (select from pg_roles where rolname = login) then execute format('create role %I login', login); end if;
  end loop;
end \$\$;
alter role app password '${APP_PASSWORD:-app}';
alter role ai password '${AI_PASSWORD:-ai}';
alter role auth password '${AUTH_PASSWORD:-auth}';
alter role auth set search_path = auth, public;
commit;
END
psql -q -v ON_ERROR_STOP=1 -d "$name" -f schema.sql -f auth.sql
./update.sh "$name"
