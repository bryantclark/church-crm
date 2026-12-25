#!/bin/sh
# Runs the permission tests on a fresh database.
set -e
cd "$(dirname "$0")"
export PGHOST="${PGHOST:-localhost}" PGUSER="${PGUSER:-postgres}" PGPASSWORD="${PGPASSWORD:-postgres}"
dropdb --if-exists --force church_cards_db_test 2>/dev/null
./create.sh church_cards_db_test
psql -qAt -v ON_ERROR_STOP=1 -d church_cards_db_test -f test.sql
./test-update.sh church_cards_db_test
