#!/bin/bash
# Follows docs/hosting.md on this machine: sets up, signs in, updates, restores a copy, and moves to a new server.
# Uses ports 80 and 443. Takes the committed files, and builds the app unless SKIP_BUILD is set.
set -eo pipefail
cd "$(dirname "$0")/.."
folder=$(mktemp -d)
export COMPOSE_PROJECT_NAME=church-cards-test
finish() {
  code=$?
  [ $code = 0 ] || docker compose logs --tail 20
  docker compose down --volumes --timeout 1 2>/dev/null
  docker run --rm -v "$folder:/it" caddy:2 rm -rf /it/old/backups /it/new/backups /it/elsewhere
  rm -rf "$folder"
  exit $code
}
mkdir "$folder"/{old,new,elsewhere}
for server in old new; do git archive HEAD | tar x -C "$folder/$server"; done
cd "$folder/old"
trap finish EXIT

post() { curl -sk --fail-with-body --retry 40 --retry-delay 1 --retry-connrefused --max-time 10 "https://localhost/api/$1" \
  -H 'content-type: application/json' -H 'origin: https://localhost' -H "authorization: Bearer $token" -H "x-church: $church" -d "$2" "${@:3}"; }
query() { docker compose exec -T db psql -U postgres -qAt church_cards -c "$1"; }
restore() {
  docker compose stop app 2>/dev/null
  docker compose exec -T db dropdb -U postgres --force church_cards
  docker compose exec -T db createdb -U postgres church_cards
  docker compose exec -T backup pg_restore -h db -U postgres -d church_cards "/$1"
  docker compose up -d 2>/dev/null
}
step() { echo "== $1"; }

step 'set up'
printf 'localhost\n\ncards@example.com\n' | scripts/setup.sh 2>/dev/null
# A folder stands in for the storage service.
sed -i 's/^# COMPOSE_PROFILES/COMPOSE_PROFILES/; s|^OFFSITE=.*|OFFSITE=/elsewhere|' .env
echo 'services: { offsite: { volumes: [../elsewhere:/elsewhere] } }' > compose.override.yaml
[ -n "$SKIP_BUILD" ] || docker compose build -q app db
docker compose up -d --quiet-pull 2>/dev/null

step 'sign in and add a church and a person'
post auth/email-otp/send-verification-otp '{"email":"pat@example.com","type":"sign-in"}' > /dev/null
otp=$(docker compose logs app | grep -oE '[0-9]{8} is your' | tail -1 | cut -c1-8)
token=$(post auth/sign-in/email-otp '{"email":"pat@example.com","otp":"'"$otp"'"}' -D - -o /dev/null | tr -d '\r' | sed -n 's/^set-auth-token: //p')
church=$(post createChurch '{"name":"Chapel","pastor":"Pat"}' | grep -oE '[0-9a-f-]{36}')
[ "$(post canCreateChurch '')" = false ]
post savePerson '{"name":"Mabel Stroud","status":"member"}' > /dev/null

step 'update the database'
echo 'create table pet (name text);' > db/updates/999-pet.sql
docker compose up -d 2>/dev/null
[ "$(query "select name from applied_update where name = '999-pet'")" = 999-pet ]

step 'lose everyone, then restore the copy saved before the update'
query 'delete from person'
backup=$(ls backups/before-999-pet-*.dump)
restore "$backup"
post listPeople '' | grep -q 'Mabel Stroud'
[ "$(query "select count(*) from pet")" = 0 ]

step 'tonight'\''s copy'
tonight=$(docker compose exec -T backup pg_restore -l "/$(ls backups/20*.dump)")
grep -q 'TABLE DATA public person' <<< "$tonight"

step 'lose the server, and start again on a new one'
docker compose restart offsite 2>/dev/null
copied() { docker compose exec -T offsite restic ls latest 2>/dev/null; }
for _ in {1..40}; do grep -q "$backup" <<< "$(copied)" && break; sleep 1; done
docker compose down --volumes --timeout 1 2>/dev/null
cp .env compose.override.yaml ../new
cd ../new
docker compose run --rm offsite 'restic restore latest --target /' > /dev/null 2>&1
docker compose up -d 2>/dev/null
restore "$backup"
post listPeople '' | grep -q 'Mabel Stroud'
echo 'Hosting works.'
