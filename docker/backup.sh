#!/bin/sh
# Makes a copy (backup) of the databases and the uploaded photos every day. Keeps 14 days.
# - A copy is first written as ".part". Only a finished, good copy gets its real name.
# - Old copies are removed ONLY after a good new copy exists, so a broken day never deletes good copies.
# - The result is written to last-backup.json. The app reads it and warns the owner if backups stop working.
# Settings (for testing on a normal computer): DB_HOST (default db), BACKUP_DIR (default /backups),
# UPLOADS_DIRS (default "/uploads /uploads-demo"), DATABASES (default "cargoms cargoms_demo"), ONCE=1 = run one time only.
#
# SECOND COPY (outside this computer). A backup on the same server is lost if the server breaks.
# After each good backup, the copies are also sent to (both optional, set in .env):
# - a folder (COPY_TO_FOLDER, mounted at /backup-copy): a USB disk, or a OneDrive / Google Drive folder
# - cloud storage (COPY_BUCKET, with rclone): Cloudflare R2, Amazon S3, ...
# Copies there are kept COPY_KEEP_DAYS days (default 30). Old ones are removed only on a day when the backup itself
# worked and was sent. So if backups stop working for a long time, the last good copies stay there.
# The result is written to last-backup.json too ("copy"), so the app warns the owner if it stops working.
DB_HOST="${DB_HOST:-db}"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
UPLOADS_DIRS="${UPLOADS_DIRS:-/uploads /uploads-demo}"
DATABASES="${DATABASES:-cargoms cargoms_demo}"
KEEP_DAYS="${KEEP_DAYS:-14}"
COPY_DIR="${COPY_DIR:-/backup-copy}"
COPY_KEEP_DAYS="${COPY_KEEP_DAYS:-30}"
mkdir -p "$BACKUP_DIR"

# Sends the backup files to the second place(s). Prints "off", "ok" or "failed".
copy_away() {
  [ -z "$COPY_TO_FOLDER" ] && [ -z "$COPY_BUCKET" ] && { echo off; return; }
  C_OK=1
  if [ -n "$COPY_TO_FOLDER" ]; then
    # Only new files are copied. A file is first copied as ".part", so a broken copy never looks good.
    if [ -d "$COPY_DIR" ] && [ -w "$COPY_DIR" ]; then
      for F in "$BACKUP_DIR"/*.dump "$BACKUP_DIR"/photos-*.tar.gz; do
        [ -f "$F" ] || continue
        N=$(basename "$F")
        [ -f "$COPY_DIR/$N" ] && [ "$(wc -c < "$COPY_DIR/$N")" = "$(wc -c < "$F")" ] && continue
        if cp "$F" "$COPY_DIR/$N.part" && mv "$COPY_DIR/$N.part" "$COPY_DIR/$N"; then
          echo "Second copy (folder): $N" >&2
        else
          rm -f "$COPY_DIR/$N.part"; C_OK=0; echo "SECOND COPY FAILED (folder): $N" >&2
        fi
      done
      [ "$C_OK" = 1 ] && [ "$OK" = 1 ] && find "$COPY_DIR" -maxdepth 1 \( -name "*.dump" -o -name "photos-*.tar.gz" \) -mtime +"$COPY_KEEP_DAYS" -exec rm -f {} \;
    else
      C_OK=0; echo "SECOND COPY FAILED: the folder $COPY_TO_FOLDER cannot be used (is the disk there?)" >&2
    fi
  fi
  if [ -n "$COPY_BUCKET" ]; then
    # rclone copies only new or changed files, and checks each file after sending it.
    if rclone copy "$BACKUP_DIR" "cloud:$COPY_BUCKET/cargoms-backups" --include "*.dump" --include "photos-*.tar.gz" \
      --retries 5 --low-level-retries 20 --stats 0 >&2; then
      echo "Second copy (cloud): done" >&2
      [ "$OK" = 1 ] && rclone delete "cloud:$COPY_BUCKET/cargoms-backups" --min-age "${COPY_KEEP_DAYS}d" >&2
    else
      C_OK=0; echo "SECOND COPY FAILED (cloud): please check the BACKUP_S3_ values in .env" >&2
    fi
  fi
  if [ "$C_OK" = 1 ]; then echo ok; else echo failed; fi
}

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
  LAST_GOOD=$(sed -n 's/.*"lastGoodAt":"\([^"]*\)".*/\1/p' "$BACKUP_DIR/last-backup.json" 2>/dev/null)
  COPY_GOOD=$(sed -n 's/.*"copyGoodAt":"\([^"]*\)".*/\1/p' "$BACKUP_DIR/last-backup.json" 2>/dev/null)
  if [ "$OK" = 1 ]; then
    # Only now remove copies older than KEEP_DAYS.
    find "$BACKUP_DIR" -maxdepth 1 \( -name "*.dump" -o -name "photos-*.tar.gz" \) -mtime +"$KEEP_DAYS" -exec rm -f {} \;
    LAST_GOOD="$NOW"
  fi
  # The second copy also sends the good files of earlier days, if they were not sent yet.
  COPY=$(copy_away)
  # Only a new backup that was sent counts as a good second copy (sending the old files again does not).
  [ "$COPY" = ok ] && [ "$OK" = 1 ] && COPY_GOOD="$NOW"
  [ "$OK" = 1 ] && OKJ=true || OKJ=false
  echo "{\"ok\":$OKJ,\"at\":\"$NOW\",\"lastGoodAt\":\"${LAST_GOOD}\",\"files\":\"$(echo $FILES)\",\"copy\":\"$COPY\",\"copyGoodAt\":\"${COPY_GOOD}\"}" > "$BACKUP_DIR/last-backup.json"
}

if [ "$ONCE" = "1" ]; then backup_once; exit 0; fi
while true; do
  backup_once
  sleep 86400
done
