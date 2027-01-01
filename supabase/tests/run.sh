#!/usr/bin/env bash
# Applies every migration to an EMPTY local Postgres, then runs policies.sql.
# Connects with the usual PGHOST / PGPORT / PGUSER / PGPASSWORD variables.
set -euo pipefail
cd "$(dirname "$0")"
case "${PGHOST:?point it at an empty throwaway Postgres}" in
  *supabase*) echo "Refusing to run against Supabase."; exit 1 ;;
esac
run() { psql -X -q -v ON_ERROR_STOP=1 "$@" >/dev/null; }

run -f stub.sql
for f in ../migrations/*.sql; do
  echo "apply $(basename "$f")"
  run -f "$f"
done
run -f ../migrations/20270101180000_review_fixes.sql # must be safe to run twice
run -f policies.sql
echo "All policy checks passed."
