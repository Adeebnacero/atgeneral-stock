#!/usr/bin/env bash
# Runs every migration and database test against a throwaway Postgres.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres scripts/db-test.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB="atg_test_$$"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -d "$DB" -v ON_ERROR_STOP=1 -q -f supabase/tests/00_stub_auth.sql
for f in supabase/migrations/*.sql; do psql -d "$DB" -v ON_ERROR_STOP=1 -q -f "$f"; done
for f in supabase/tests/*.test.sql; do psql -d "$DB" -v ON_ERROR_STOP=1 -q -f "$f"; done
