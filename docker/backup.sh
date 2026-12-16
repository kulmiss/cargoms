#!/bin/sh
# Makes a copy (backup) of the databases and the uploaded photos every day. Keeps 14 days.
# - A copy is first written as ".part". Only a finished, good copy gets its real name.
# - Old copies are removed ONLY after a good new copy exists, so a broken day never deletes good copies.
# - The result is written to last-backup.json. The app reads it and warns the owner if backups stop working.
# Settings (for testing on a normal computer): DB_HOST (default db), BACKUP_DIR (default /backups),
# UPLOADS_DIRS (default "/uploads /uploads-demo"), DATABASES (default "cargoms cargoms_demo"), ONCE=1 = run one time only.
DB_HOST="${DB_HOST:-db}"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
UPLOADS_DIRS="${UPLOADS_DIRS:-/uploads /uploads-demo}"
DATABASES="${DATABASES:-cargoms cargoms_demo}"
KEEP_DAYS="${KEEP_DAYS:-14}"
mkdir -p "$BACKUP_DIR"

backup_once() {
  STAMP=$(date +%Y-%m-%d_%H%M)
  OK=1
  FILES=""
  for DB in $DATABASES; do
    OUT="$BACKUP_DIR/${DB}_${STAMP}.dump"
    if pg_dump -h "$DB_HOST" -U postgres -Fc "$DB" > "$OUT.part" && pg_restore --list "$OUT.part" > /dev/null; then
      mv "$OUT.part" "$OUT"
      FILES="$FILES ${DB}_${STAMP}.dump"
      echo "Backup done: ${DB}_${STAMP}.dump"
    else
      rm -f "$OUT.part"
      OK=0
      echo "BACKUP FAILED: $DB"
    fi
  done
  for DIR in $UPLOADS_DIRS; do
    [ -d "$DIR" ] || continue
    NAME="photos-$(basename "$DIR")_${STAMP}.tar.gz"
    if tar -czf "$BACKUP_DIR/$NAME.part" -C "$DIR" . ; then
      mv "$BACKUP_DIR/$NAME.part" "$BACKUP_DIR/$NAME"
      FILES="$FILES $NAME"
      echo "Backup done: $NAME"
    else
      rm -f "$BACKUP_DIR/$NAME.part"
      OK=0
      echo "BACKUP FAILED: photos in $DIR"
    fi
  done
  NOW=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  if [ "$OK" = 1 ]; then
    # Only now remove copies older than KEEP_DAYS.
    find "$BACKUP_DIR" -maxdepth 1 \( -name "*.dump" -o -name "photos-*.tar.gz" \) -mtime +"$KEEP_DAYS" -exec rm -f {} \;
    echo "{\"ok\":true,\"at\":\"$NOW\",\"lastGoodAt\":\"$NOW\",\"files\":\"$(echo $FILES)\"}" > "$BACKUP_DIR/last-backup.json"
  else
    LAST_GOOD=$(sed -n 's/.*"lastGoodAt":"\([^"]*\)".*/\1/p' "$BACKUP_DIR/last-backup.json" 2>/dev/null)
    echo "{\"ok\":false,\"at\":\"$NOW\",\"lastGoodAt\":\"${LAST_GOOD}\",\"files\":\"$(echo $FILES)\"}" > "$BACKUP_DIR/last-backup.json"
  fi
}

if [ "$ONCE" = "1" ]; then backup_once; exit 0; fi
while true; do
  backup_once
  sleep 86400
done
