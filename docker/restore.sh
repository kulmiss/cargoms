#!/bin/sh
# Puts a backup back (restore). Run on the server, in the cargoms folder:
#   docker compose stop app demo
#   docker compose run --rm -e PGPASSWORD=postgres backup sh /restore.sh cargoms_2026-12-16_0300.dump
#   docker compose start app demo
# The database named in the file (cargoms or cargoms_demo) is replaced by the backup.
# Photos: add the photos file too, like:  sh /restore.sh cargoms_2026-12-16_0300.dump photos-uploads_2026-12-16_0300.tar.gz
set -e
DB_HOST="${DB_HOST:-db}"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
DUMP="$1"
PHOTOS="$2"
[ -n "$DUMP" ] || { echo "Please give the backup file name, like cargoms_2026-12-16_0300.dump"; ls "$BACKUP_DIR"; exit 1; }
DB="${TARGET_DB:-$(echo "$DUMP" | sed 's/_[0-9]\{4\}-.*//')}"
echo "Checking the backup file..."
pg_restore --list "$BACKUP_DIR/$DUMP" > /dev/null
echo "Putting $DUMP back into the database $DB ..."
psql -h "$DB_HOST" -U postgres -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$DB\" WITH (FORCE);" -c "CREATE DATABASE \"$DB\";"
pg_restore -h "$DB_HOST" -U postgres -d "$DB" --no-owner --exit-on-error "$BACKUP_DIR/$DUMP"
if [ -n "$PHOTOS" ]; then
  case "$PHOTOS" in *uploads-demo*) TO="${UPLOADS_DEMO_DIR:-/uploads-demo}";; *) TO="${UPLOADS_DIR:-/uploads}";; esac
  echo "Putting the photos back into $TO ..."
  mkdir -p "$TO"
  tar -xzf "$BACKUP_DIR/$PHOTOS" -C "$TO"
fi
echo "Done. Start the app again: docker compose start app demo"
