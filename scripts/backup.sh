#!/usr/bin/env bash
# Writes an encrypted backup of the app's tables: backup.sh <file.gpg>
# Unencrypted data only ever passes between programs and is never put in a file.
source "$(dirname "$0")/databaseTools.sh"
file="${1:?Usage: backup.sh <file.gpg>}"

# Anyone can download backups of a public repository and try to guess.
if [ "${#BACKUP_PASSPHRASE}" -lt 24 ]; then
  echo 'BACKUP_PASSPHRASE must have at least 24 characters.' >&2
  exit 1
fi

# With `--schema` alone the extensions that search needs would be left out.
pg_dump "$DIRECT_URL" --schema=app --extension=unaccent --extension=pg_trgm --format=custom --no-owner --no-acl | encrypt "$file"

# Reads all of it back, so that a broken backup is noticed today.
tables="$(decrypt "$file" | pg_restore --file=- | grep -c '^COPY app\.')"
if [ "$tables" -lt 10 ]; then
  echo "The backup holds only $tables tables." >&2
  exit 1
fi
echo "Backup written and read back: $tables tables."
