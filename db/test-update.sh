#!/bin/sh
# Checks update.sh against a copy of this folder holding made-up updates.
set -e
folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT
cp "$(dirname "$0")/update.sh" "$folder"
mkdir "$folder/updates" "$folder/backups"
export BACKUPS="$folder/backups"

run() { "$folder/update.sh" "$1" 2>/dev/null || echo failed; }
is() { [ "$2" = "$3" ] && echo "ok $1" || { echo "FAILED $1: got '$2', not '$3'"; exit 1; }; }
query() { psql -qAt -d "$1" -c "$2"; }

echo 'create table pet (name text);' > "$folder/updates/901-pet.sql"
echo "insert into pet values ('Rex');" > "$folder/updates/902-rex.sql"
is 'updates run in order' "$(run "$1")" "$(printf 'Applied 901-pet\nApplied 902-rex')"
is 'a copy is saved once, before any of them' "$(ls "$BACKUPS" | sed 's/-20.*//')" before-901-pet
is 'the copy can be read and does not have them' "$(pg_restore -l "$BACKUPS"/* | grep -c 'TABLE public \(church\|pet\) ')" 1
is 'they do not run twice' "$(run "$1")$(query "$1" 'select count(*) from pet')" 1
echo "insert into pet values ('Tom'); select 1 / 0;" > "$folder/updates/903-broken.sql"
echo "insert into pet values ('Kit');" > "$folder/updates/904-later.sql"
is 'a broken update stops there' "$(run "$1")" failed
is 'and leaves nothing behind' "$(query "$1" "select string_agg(name, ',') from pet")" Rex
echo "insert into pet values ('Tom');" > "$folder/updates/903-broken.sql"
is 'once fixed, the rest run' "$(run "$1")" "$(printf 'Applied 903-broken\nApplied 904-later')"
is 'the app cannot see which have run' "$(query "$1" "select has_table_privilege('app', 'applied_update', 'select')")" f
