#!/bin/bash
# Follows docs/hosting.md on this machine: sets up, signs in, updates, loses everything and restores it.
# Uses ports 80 and 443. Takes the committed files, and builds the app unless SKIP_BUILD is set.
set -eo pipefail
cd "$(dirname "$0")/.."
folder=$(mktemp -d)
export COMPOSE_PROJECT_NAME=church-cards-test
finish() {
  code=$?
  [ $code = 0 ] || docker compose logs --tail 20
  docker compose down --volumes --timeout 1 2>/dev/null
  docker run --rm -v "$folder:/it" caddy:2 rm -rf /it/backups
  rm -rf "$folder"
  exit $code
}
git archive HEAD | tar x -C "$folder"
cd "$folder"
trap finish EXIT

post() { curl -sk --fail-with-body --retry 40 --retry-delay 1 --retry-connrefused --max-time 10 "https://localhost/api/$1" \
  -H 'content-type: application/json' -H 'origin: https://localhost' -H "authorization: Bearer $token" -H "x-church: $church" -d "$2" "${@:3}"; }
query() { docker compose exec -T db psql -U postgres -qAt church_cards -c "$1"; }
step() { echo "== $1"; }

step 'set up'
printf 'localhost\n\ncards@example.com\n' | scripts/setup.sh 2>/dev/null
[ -n "$SKIP_BUILD" ] || docker compose build -q app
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
docker compose stop app 2>/dev/null
docker compose exec db dropdb -U postgres --force church_cards
docker compose exec db createdb -U postgres church_cards
docker compose exec backup pg_restore -h db -U postgres -d church_cards "/$backup"
docker compose up -d 2>/dev/null
post listPeople '' | grep -q 'Mabel Stroud'
[ "$(query "select count(*) from pet")" = 0 ]

step 'tonight'\''s copy'
pg_restore=$(docker compose exec -T backup pg_restore -l "/$(ls backups/20*.dump)")
grep -q 'TABLE DATA public person' <<< "$pg_restore"
echo 'Hosting works.'
