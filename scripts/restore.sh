#!/usr/bin/env bash
# Puts a backup into the database at DIRECT_URL, which must not hold the app yet: restore.sh <file.gpg>
source "$(dirname "$0")/databaseTools.sh"
file="${1:?Usage: restore.sh <file.gpg>}"

if [ -n "$(psql "$DIRECT_URL" -XAtc "select 1 from pg_namespace where nspname = 'app'")" ]; then
  echo 'This database holds the app already. Restore into a new one; nothing was changed.' >&2
  exit 1
fi

# All or nothing. Comments are left out, because Supabase keeps those on extensions to itself.
decrypt "$file" | pg_restore --file=- --no-owner --no-acl --no-comments \
  | psql "$DIRECT_URL" -X --quiet --output=/dev/null --set=ON_ERROR_STOP=1 --single-transaction

psql "$DIRECT_URL" -XAtc "select 'Restored: ' || (select count(*) from app.users) || ' accounts, ' || (select count(*) from app.trips) || ' trips, ' || (select count(*) from app.cities) || ' cities; search ' || case app.unaccent('é') when 'e' then 'works.' else 'does not work.' end"
