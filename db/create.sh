#!/bin/sh
# Creates an up-to-date database and its three logins. Needs a Postgres superuser: db/create.sh [name]
set -e
cd "$(dirname "$0")"
name=${1:-church_cards}
createdb "$name"
psql -q -v ON_ERROR_STOP=1 -d "$name" -c "do \$\$ begin create role auth login; exception when duplicate_object then null; end \$\$" \
  -f schema.sql -f auth.sql \
  -c "alter role app password '${APP_PASSWORD:-app}'" \
  -c "alter role ai password '${AI_PASSWORD:-ai}'" \
  -c "alter role auth password '${AUTH_PASSWORD:-auth}'"
./update.sh "$name"
