#!/bin/sh
# Makes a copy (backup) of the databases and the uploaded photos every day. Keeps 14 days.
# - It looks at the clock every minute: is the last good copy 24 hours old? Then it makes a new one. So a computer that
#   was off or asleep gets its backup soon after it wakes up. (A long "sleep" stops counting while a computer sleeps.)
# - A backup that failed is tried again after 10 minutes, and then every 6 hours. Not only the next day.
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
#
# PASSWORD LOCK (BACKUP_PASSWORD in .env). The files hold customer names and phone numbers.
# With a password, every file is locked (encrypted with gpg, AES-256) and gets ".gpg" at the end of its name.
# Nobody can read a locked file without the password. restore.sh opens it with the same password.
# IMPORTANT: if the password is lost, the locked files can never be opened. Write it on paper.
DB_HOST="${DB_HOST:-db}"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
UPLOADS_DIRS="${UPLOADS_DIRS:-/uploads /uploads-demo}"
DATABASES="${DATABASES:-cargoms cargoms_demo}"
KEEP_DAYS="${KEEP_DAYS:-14}"
COPY_DIR="${COPY_DIR:-/backup-copy}"
COPY_KEEP_DAYS="${COPY_KEEP_DAYS:-30}"
EVERY="${EVERY:-86400}"             # seconds between two good backups
LOOK_EVERY="${LOOK_EVERY:-60}"      # how often it looks at the clock
RETRY_FIRST="${RETRY_FIRST:-600}"   # after the first failed try
RETRY_LATER="${RETRY_LATER:-21600}" # after each next failed try
DB_WAIT="${DB_WAIT:-600}"           # how long it waits for a database that is still starting
mkdir -p "$BACKUP_DIR"

# Locks one file with the password: FILE becomes FILE.gpg, and the open FILE is removed.
# The locked file is opened one time as a test, so a broken lock never looks good.
lock() {
  if printf '%s' "$BACKUP_PASSWORD" | gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 0 \
      --symmetric --cipher-algo AES256 --compress-algo none -o "$1.gpg.part" "$1" \
    && printf '%s' "$BACKUP_PASSWORD" | gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 0 \
      --decrypt "$1.gpg.part" 2>/dev/null | cmp -s - "$1"; then
    touch -r "$1" "$1.gpg.part" # keep the date of the file, so old copies are still removed on time
    mv "$1.gpg.part" "$1.gpg" && rm -f "$1"
  else
    rm -f "$1.gpg.part"
    return 1
  fi
}

# After a good backup file is written: locks it when a password is set. Prints the final file name.
finish() {
  if [ -n "$BACKUP_PASSWORD" ]; then
    if lock "$BACKUP_DIR/$1"; then echo "$1.gpg"; else rm -f "$BACKUP_DIR/$1"; return 1; fi
  else
    echo "$1"
  fi
}

# Sends the backup files to the second place(s). Prints "off", "ok" or "failed".
copy_away() {
  [ -z "$COPY_TO_FOLDER" ] && [ -z "$COPY_BUCKET" ] && { echo off; return; }
  C_OK=1
  if [ -n "$COPY_TO_FOLDER" ]; then
    # Only new files are copied. A file is first copied as ".part", so a broken copy never looks good.
    if [ -d "$COPY_DIR" ] && [ -w "$COPY_DIR" ]; then
      for F in "$BACKUP_DIR"/*.dump "$BACKUP_DIR"/photos-*.tar.gz "$BACKUP_DIR"/*.dump.gpg "$BACKUP_DIR"/photos-*.tar.gz.gpg; do
        [ -f "$F" ] || continue
        N=$(basename "$F")
        [ -f "$COPY_DIR/$N" ] && [ "$(wc -c < "$COPY_DIR/$N")" = "$(wc -c < "$F")" ] && continue
        if cp "$F" "$COPY_DIR/$N.part" && mv "$COPY_DIR/$N.part" "$COPY_DIR/$N"; then
          echo "Second copy (folder): $N" >&2
        else
          rm -f "$COPY_DIR/$N.part"; C_OK=0; echo "SECOND COPY FAILED (folder): $N" >&2
        fi
      done
      [ "$C_OK" = 1 ] && [ "$OK" = 1 ] && find "$COPY_DIR" -maxdepth 1 \( -name "*.dump" -o -name "photos-*.tar.gz" -o -name "*.dump.gpg" -o -name "photos-*.tar.gz.gpg" \) -mtime +"$COPY_KEEP_DAYS" -exec rm -f {} \;
      # An open (not locked) file in the second place is removed when its locked copy is there too.
      if [ "$C_OK" = 1 ] && [ -n "$BACKUP_PASSWORD" ]; then
        for F in "$COPY_DIR"/*.dump "$COPY_DIR"/photos-*.tar.gz; do
          [ -f "$F" ] && [ -f "$F.gpg" ] && rm -f "$F"
        done
      fi
    else
      C_OK=0; echo "SECOND COPY FAILED: the folder $COPY_TO_FOLDER cannot be used (is the disk there?)" >&2
    fi
  fi
  if [ -n "$COPY_BUCKET" ]; then
    # rclone copies only new or changed files, and checks each file after sending it.
    if rclone copy "$BACKUP_DIR" "cloud:$COPY_BUCKET/cargoms-backups" --include "*.dump" --include "photos-*.tar.gz" \
      --include "*.dump.gpg" --include "photos-*.tar.gz.gpg" \
      --retries 5 --low-level-retries 20 --stats 0 >&2; then
      echo "Second copy (cloud): done" >&2
      [ "$OK" = 1 ] && rclone delete "cloud:$COPY_BUCKET/cargoms-backups" --min-age "${COPY_KEEP_DAYS}d" >&2
    else
      C_OK=0; echo "SECOND COPY FAILED (cloud): please check the BACKUP_S3_ values in .env" >&2
    fi
  fi
  if [ "$C_OK" = 1 ]; then echo ok; else echo failed; fi
}

# One value out of last-backup.json, like: last_status lastGoodAt
last_status() { sed -n "s/.*\"$1\":\"\([^\"]*\)\".*/\1/p" "$BACKUP_DIR/last-backup.json" 2>/dev/null; }

last_failed() { grep -q '"ok":false' "$BACKUP_DIR/last-backup.json" 2>/dev/null; }

# The photo file of the last try, when it is there and not older than a day.
photos_of_last_try() {
  for N in $(last_status files); do
    case "$N" in "photos-$1_"*) ;; *) continue ;; esac
    [ -n "$(find "$BACKUP_DIR/$N" -mmin -1440 2>/dev/null)" ] && { echo "$N"; return 0; }
  done
  return 1
}

backup_once() {
  STAMP=$(date +%Y-%m-%d_%H%M)
  # Half files of a backup that was stopped in the middle (the server went off). They only fill the disk.
  find "$BACKUP_DIR" -maxdepth 1 -name "*.part" -mtime +1 -exec rm -f {} \;
  OK=1
  FILES=""
  LOCKED=false
  if [ -n "$BACKUP_PASSWORD" ]; then
    LOCKED=true
    # Open files of earlier days (made before the password was set) are locked now too.
    for F in "$BACKUP_DIR"/*.dump "$BACKUP_DIR"/photos-*.tar.gz; do
      [ -f "$F" ] || continue
      if lock "$F"; then echo "Locked an older file: $(basename "$F").gpg"; else echo "COULD NOT LOCK: $(basename "$F")"; fi
    done
  fi
  for DB in $DATABASES; do
    OUT="$BACKUP_DIR/${DB}_${STAMP}.dump"
    if pg_dump -h "$DB_HOST" -U postgres -Fc "$DB" > "$OUT.part" && pg_restore --list "$OUT.part" > /dev/null; then
      mv "$OUT.part" "$OUT"
      if NAME=$(finish "${DB}_${STAMP}.dump"); then
        FILES="$FILES $NAME"
        echo "Backup done: $NAME"
      else
        OK=0
        echo "BACKUP FAILED: $DB (the file could not be locked with the password)"
      fi
    else
      rm -f "$OUT.part"
      OK=0
      echo "BACKUP FAILED: $DB"
    fi
  done
  for DIR in $UPLOADS_DIRS; do
    [ -d "$DIR" ] || continue
    NAME="photos-$(basename "$DIR")_${STAMP}.tar.gz"
    # Trying again after a failed backup: photos that were copied well a short time ago are not copied again.
    # Else every new try fills the disk with the same photos.
    if [ -n "$RETRY" ] && last_failed && HAVE=$(photos_of_last_try "$(basename "$DIR")"); then
      FILES="$FILES $HAVE"
      echo "Photos are copied already: $HAVE"
      continue
    fi
    # 1 = only a warning: somebody added a photo while the photos were copied. The file is good, and the new photo
    # comes in the next backup. Before, the whole backup counted as failed (and an update stopped). 2 = a real problem.
    tar -czf "$BACKUP_DIR/$NAME.part" -C "$DIR" .
    if [ $? -le 1 ]; then
      mv "$BACKUP_DIR/$NAME.part" "$BACKUP_DIR/$NAME"
      if NAME=$(finish "$NAME"); then
        FILES="$FILES $NAME"
        echo "Backup done: $NAME"
      else
        OK=0
        echo "BACKUP FAILED: photos in $DIR (the file could not be locked with the password)"
      fi
    else
      rm -f "$BACKUP_DIR/$NAME.part"
      OK=0
      echo "BACKUP FAILED: photos in $DIR"
    fi
  done
  NOW=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  LAST_GOOD=$(last_status lastGoodAt)
  COPY_GOOD=$(last_status copyGoodAt)
  if [ "$OK" = 1 ]; then
    # Only now remove copies older than KEEP_DAYS.
    find "$BACKUP_DIR" -maxdepth 1 \( -name "*.dump" -o -name "photos-*.tar.gz" -o -name "*.dump.gpg" -o -name "photos-*.tar.gz.gpg" \) -mtime +"$KEEP_DAYS" -exec rm -f {} \;
    LAST_GOOD="$NOW"
  fi
  # The second copy also sends the good files of earlier days, if they were not sent yet.
  COPY=$(copy_away)
  # Only a new backup that was sent counts as a good second copy (sending the old files again does not).
  [ "$COPY" = ok ] && [ "$OK" = 1 ] && COPY_GOOD="$NOW"
  [ "$OK" = 1 ] && OKJ=true || OKJ=false
  echo "{\"ok\":$OKJ,\"at\":\"$NOW\",\"lastGoodAt\":\"${LAST_GOOD}\",\"files\":\"$(echo $FILES)\",\"locked\":$LOCKED,\"copy\":\"$COPY\",\"copyGoodAt\":\"${COPY_GOOD}\"}" > "$BACKUP_DIR/last-backup.json"
}

# Is it time? Yes when the last good backup is 24 hours old, when there is none, or when the last try failed.
# A time in the future means that the clock of the computer was wrong: then it also makes a backup.
is_due() {
  last_failed && return 0
  AT=$(last_status lastGoodAt)
  GOOD=$( [ -n "$AT" ] && date -d "$AT" +%s 2>/dev/null || echo 0)
  AGE=$(($(date +%s) - GOOD))
  [ "$AGE" -ge "$EVERY" ] || [ "$AGE" -lt -3600 ]
}

# Only one backup at a time: the update button makes one too, and both could write the same file.
# The second one waits (at most one hour). backup_alone if_due = after the wait, look again if it is still needed.
backup_alone() {
  (
    command -v flock > /dev/null && flock -w 3600 9
    [ "$1" = if_due ] && ! is_due && exit 0
    backup_once
  ) 9> "$BACKUP_DIR/.lock"
}

RETRY=""
if [ "$ONCE" = "1" ]; then backup_alone; exit 0; fi
# The button "Make a backup file" (one zip with everything) works next to the daily backup.
[ -f /whole-backup.sh ] && { while true; do sh /whole-backup.sh; sleep 5; done & }

TRIES=0      # failed tries, one after the other
NEXT_TRY=0   # after a failed try: not before this time
DB_SINCE=""  # since when the database does not answer
while true; do
  T=$(date +%s)
  # (The second part: the clock was put back, so NEXT_TRY is much too far away.)
  if is_due && { [ "$T" -ge "$NEXT_TRY" ] || [ $((NEXT_TRY - T)) -gt "$RETRY_LATER" ]; }; then
    # When the computer starts, this box can be faster than the database. Then wait a little, else the backup fails.
    if ! pg_isready -q -h "$DB_HOST" -U postgres && [ $((T - ${DB_SINCE:=$T})) -lt "$DB_WAIT" ]; then
      [ "$DB_SINCE" = "$T" ] && echo "The database does not answer yet. The backup waits for it."
    else
      DB_SINCE=""
      backup_alone if_due
      if is_due; then
        TRIES=$((TRIES + 1))
        RETRY=1
        [ "$TRIES" = 1 ] && WAIT="$RETRY_FIRST" || WAIT="$RETRY_LATER"
        NEXT_TRY=$(($(date +%s) + WAIT))
        echo "The backup did not work. It tries again in $((WAIT / 60)) minutes."
      else
        TRIES=0; RETRY=""; NEXT_TRY=0
      fi
    fi
  fi
  sleep "$LOOK_EVERY"
done
