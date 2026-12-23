#!/bin/sh
# Puts a backup back (restore). Run on the server, in the cargoms folder:
#   docker compose stop app demo
#   docker compose run --rm --entrypoint sh backup /restore.sh cargoms_2026-12-16_0300.dump
#   docker compose start app demo
# A locked file (its name ends with ".gpg") is opened with BACKUP_PASSWORD from .env. Use the full name, like
#   cargoms_2026-12-16_0300.dump.gpg   and   photos-uploads_2026-12-16_0300.tar.gz.gpg
# If the password in .env is not the one the file was locked with, it stops and changes nothing.
# The database named in the file (cargoms or cargoms_demo) is replaced by the backup.
# Photos: add the photos file too, like:  sh /restore.sh cargoms_2026-12-16_0300.dump photos-uploads_2026-12-16_0300.tar.gz
set -e
DB_HOST="${DB_HOST:-db}"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
DUMP="$1"
PHOTOS="$2"
[ -n "$DUMP" ] || { echo "Please give the backup file name, like cargoms_2026-12-16_0300.dump"; ls "$BACKUP_DIR"; exit 1; }
DB="${TARGET_DB:-$(echo "$DUMP" | sed 's/_[0-9]\{4\}-.*//')}"
# Opens a locked file (FILE.gpg) and writes it to the place given.
unlock() {
  [ -n "$BACKUP_PASSWORD" ] || { echo "This file is locked. Put its password in .env as BACKUP_PASSWORD and try again."; exit 1; }
  printf '%s' "$BACKUP_PASSWORD" | gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 0 --decrypt -o "$2" "$1" \
    || { rm -f "$2"; echo "The file could not be opened. Is BACKUP_PASSWORD in .env the password this file was locked with?"; exit 1; }
}
WORK=""
trap '[ -n "$WORK" ] && rm -rf "$WORK"' EXIT
DUMP_FILE="$BACKUP_DIR/$DUMP"
case "$DUMP" in *.gpg)
  WORK=$(mktemp -d)
  echo "Opening the locked file..."
  unlock "$BACKUP_DIR/$DUMP" "$WORK/db.dump"
  DUMP_FILE="$WORK/db.dump";;
esac
PHOTOS_FILE="$BACKUP_DIR/$PHOTOS"
case "$PHOTOS" in *.gpg)
  [ -n "$WORK" ] || WORK=$(mktemp -d)
  unlock "$BACKUP_DIR/$PHOTOS" "$WORK/photos.tar.gz"
  PHOTOS_FILE="$WORK/photos.tar.gz";;
esac
echo "Checking the backup file..."
pg_restore --list "$DUMP_FILE" > /dev/null
echo "Putting $DUMP back into the database $DB ..."
psql -h "$DB_HOST" -U postgres -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$DB\" WITH (FORCE);" -c "CREATE DATABASE \"$DB\";"
pg_restore -h "$DB_HOST" -U postgres -d "$DB" --no-owner --exit-on-error "$DUMP_FILE"
if [ -n "$PHOTOS" ]; then
  case "$PHOTOS" in *uploads-demo*) TO="${UPLOADS_DEMO_DIR:-/uploads-demo}";; *) TO="${UPLOADS_DIR:-/uploads}";; esac
  echo "Putting the photos back into $TO ..."
  mkdir -p "$TO"
  tar -xzf "$PHOTOS_FILE" -C "$TO"
fi
echo "Done. Start the app again: docker compose start app demo"
