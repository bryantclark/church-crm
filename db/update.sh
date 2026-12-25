#!/bin/sh
# Applies each file in db/updates that this database does not have yet, in order: db/update.sh [name]
# With BACKUPS set to a folder, saves a copy there first. Safe to run at any time.
set -e
cd "$(dirname "$0")"
name=${1:-church_cards}
sql() { psql -qAt -v ON_ERROR_STOP=1 -d "$name" "$@"; }

sql -c 'set client_min_messages = warning' \
  -c 'create table if not exists applied_update (name text primary key, applied_at timestamptz not null default now())' \
  -c 'alter table applied_update enable row level security'

for file in updates/*.sql; do
  [ -e "$file" ] || continue
  update=$(basename "$file" .sql)
  [ -z "$(sql -c "select 1 from applied_update where name = '$update'")" ] || continue
  if [ -n "$BACKUPS" ] && [ -z "$saved" ]; then
    saved=$BACKUPS/before-$update-$(date +%F-%H%M%S).dump
    (umask 077 && pg_dump -Fc -d "$name" -f "$saved")
  fi
  sql -1 -f "$file" -c "insert into applied_update (name) values ('$update')"
  echo "Applied $update"
done
