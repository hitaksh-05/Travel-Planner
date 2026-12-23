# Shared by backup.sh and restore.sh. Both need PostgreSQL 17 tools and gpg.
set -euo pipefail
umask 077

for name in DIRECT_URL BACKUP_PASSPHRASE; do
  if [ -z "${!name:-}" ]; then
    echo "Missing setting: $name" >&2
    exit 1
  fi
done

# The database must prove who it is, over an encrypted connection. For a database
# on this computer, set PGSSLMODE=disable.
export PGSSLMODE="${PGSSLMODE:-verify-full}"
if [ -n "${DATABASE_CA:-}" ]; then
  certificate="$(mktemp)"
  trap 'rm -f "$certificate"' EXIT
  printf '%b\n' "$DATABASE_CA" > "$certificate"
  export PGSSLROOTCERT="$certificate"
elif [ "$PGSSLMODE" = verify-full ]; then
  export PGSSLROOTCERT=system
fi

# The passphrase never appears in the list of running programs.
encrypt() { gpg --batch --quiet --pinentry-mode loopback --passphrase-file <(printf '%s' "$BACKUP_PASSPHRASE") --symmetric --cipher-algo AES256 --output "$1"; }
decrypt() { gpg --batch --quiet --pinentry-mode loopback --passphrase-file <(printf '%s' "$BACKUP_PASSPHRASE") --decrypt "$1"; }
