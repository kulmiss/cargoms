#!/bin/sh
# The button "Make a backup file" (menu: Update and backup). Runs in the backup box, next to the daily backup.
# The app asks for a file by writing into /whole-backup/ask. This script makes ONE zip file with everything:
#   database/ photos/ code/ excel/ secrets/ and READ-ME.txt
# The zip is locked with the password that the super admin typed (AES-256). Without the password nobody can open it.
#
# /whole-backup/ask/   the app may write here:  request/ (password, photos, excel/*.xlsx, id)  or the file "delete"
# /whole-backup/out/   only this script writes here: "status" and the zip file. The app can only read it.
# The password is only in the request, and the request is deleted before the work starts.
DB_HOST="${DB_HOST:-db}"
BOX="${WHOLE_DIR:-/whole-backup}"
WORK="${WORK_DIR:-/tmp/whole-backup}"
PROJECT="${PROJECT_DIR:-/project}"
PHOTOS="${PHOTOS_DIR:-/uploads}"
SECRETS="${SECRETS_DIR:-/secrets}"
KEEP_HOURS="${KEEP_HOURS:-24}"
set -- ${DATABASES:-cargoms} # the first database is the real one. (The demo data is not in the file.)
DB="$1"
ZIP=$(command -v 7zz || command -v 7z)

status() { # status state step message
  printf 'id=%s\nstate=%s\nstep=%s\nmessage=%s\nfile=%s\nphotos=%s\nstartedAt=%s\nat=%s\n' \
    "$ID" "$1" "$2" "$3" "$FILE" "$WITH_PHOTOS" "$STARTED" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$BOX/out/status.part"
  chmod 644 "$BOX/out/status.part" && mv "$BOX/out/status.part" "$BOX/out/status"
}
clean() { rm -rf "$WORK"; rm -f "$BOX"/out/*.zip.part "$BOX"/out/*.tmp*; }
bad() { echo "WHOLE BACKUP FAILED: $1"; clean; FILE=""; status failed "$2" "$1"; }

read_me() {
  cat <<TEXT
A FULL BACKUP OF THE SYSTEM
===========================
Made on:  $(date -u '+%Y-%m-%d %H:%M') (UTC time)
Version:  ${VERSION:-not known}
Photos:   $([ "$WITH_PHOTOS" = yes ] && echo "inside this file" || echo "NOT inside this file")

KEEP THIS FILE SAFE. It has all customers, all money and all secret keys.
A person with this file AND its password can read everything.

What is inside
  database/   all shipments, customers, workers and settings
  photos/     all photos and logos
  code/       the program, exactly the version that was running
  excel/      simple lists to read: shipments, customers, payments
  secrets/    the settings file .env with all passwords and keys

To only LOOK at your data: open the files in excel/.

To put EVERYTHING back on a new, empty computer or server (Ubuntu)
  1. Install Docker:   https://docs.docker.com/engine/install/ubuntu/
  2. Install 7-Zip:    sudo apt install p7zip-full
  3. Open the file:    7z x this-file.zip      (it asks for the password)
  4. Start:            bash code/restore-everything.sh
  It makes a new folder "cargoms", puts everything back, and starts the system.
  It never writes over a system that is there already.

To only TRY it on your own computer (the real system still runs somewhere else)
     bash code/restore-everything.sh --practice
  The copy opens at http://localhost:3000 . It sends no SMS, no WhatsApp and no Telegram.
TEXT
}

make_file() {
  clean
  R="$BOX/ask/request"
  STARTED=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  # The app can write these files, so they are only read as short, plain text. Links are not followed.
  ID=$( [ -L "$R/id" ] || head -c 64 "$R/id" | tr -cd 'A-Za-z0-9-')
  WITH_PHOTOS=no; [ -f "$R/photos" ] && WITH_PHOTOS=yes
  PASSWORD=$( [ -L "$R/password" ] || head -c 200 "$R/password" | head -1)
  mkdir -p "$WORK/all/database" "$WORK/all/excel" "$WORK/all/secrets"
  chmod 700 "$WORK"
  [ -L "$R/excel" ] || find "$R/excel" -maxdepth 1 -type f -name '*.xlsx' -exec cp {} "$WORK/all/excel/" \;
  rm -rf "$R"
  rm -f "$BOX"/out/*.zip # only one file at a time
  FILE=""
  [ -n "$ZIP" ] || { bad "The zip program is missing. Please update the system." prepare; return; }
  [ "${#PASSWORD}" -ge 12 ] || { bad "The password for the file is too short." prepare; return; }

  status working database "Copying the database..."
  NEED=$(psql -h "$DB_HOST" -U postgres -d "$DB" -tAc "SELECT pg_database_size(current_database()) / 1024" 2>/dev/null)
  [ "$WITH_PHOTOS" = yes ] && NEED=$((${NEED:-0} + $(du -sk "$PHOTOS" 2>/dev/null | cut -f1)))
  FREE=$(df -Pk "$BOX" | awk 'NR==2 {print $4}')
  [ "$FREE" -gt $((${NEED:-0} + 512000)) ] || { bad "The disk is almost full. Please make room, or make a file without photos." database; return; }
  if ! pg_dump -h "$DB_HOST" -U postgres -Fc "$DB" > "$WORK/all/database/cargoms.dump" || ! pg_restore --list "$WORK/all/database/cargoms.dump" > /dev/null; then
    bad "The database could not be copied." database; return
  fi

  status working zip "Packing and locking everything. With many photos this can take long."
  [ -f "$PROJECT/.env" ] && cp "$PROJECT/.env" "$WORK/all/secrets/.env"
  [ -f "$SECRETS/settings-key" ] && cp "$SECRETS/settings-key" "$WORK/all/secrets/settings-key"
  VERSION=$(git -c "safe.directory=*" -C "$PROJECT" log -1 --format='%h, %cd' --date=short 2>/dev/null || sed -n 's/^current=//p' "$PROJECT/control/out/version" 2>/dev/null)
  read_me > "$WORK/all/READ-ME.txt"
  # Links: the photos and the code are read from their own place, and not copied first.
  ln -s "$PROJECT" "$WORK/all/code"
  [ "$WITH_PHOTOS" = yes ] && ln -s "$PHOTOS" "$WORK/all/photos"
  NAME="full-backup_$(date +%Y-%m-%d_%H%M).zip"
  # The password goes in by the "keyboard" (stdin), so it is never seen in the list of running programs.
  ( cd "$WORK/all" && printf '%s\n%s\n' "$PASSWORD" "$PASSWORD" | "$ZIP" a -tzip -mem=AES256 -mx=1 -p -bd -bso0 "$BOX/out/$NAME.part" . \
      '-xr!node_modules' '-xr!.next' '-x!code/.env' '-x!code/backups' '-x!code/staging-backups' '-x!code/uploads' '-x!code/control/in/request' '-x!code/control/own' ) \
      > "$WORK/log" 2>&1
  CODE=$?
  # 1 = a warning (one file could not be read). 2 and more = it did not work.
  if [ $CODE -gt 1 ]; then tail -5 "$WORK/log"; bad "The zip file could not be made." zip; return; fi
  status working test "Checking the finished file..."
  if ! printf '%s\n' "$PASSWORD" | "$ZIP" t -bd -bso0 "$BOX/out/$NAME.part" > "$WORK/log" 2>&1; then
    tail -5 "$WORK/log"; bad "The finished file has a mistake. Please try again." test; return
  fi
  PASSWORD=""
  chmod 644 "$BOX/out/$NAME.part" && mv "$BOX/out/$NAME.part" "$BOX/out/$NAME"
  FILE="$NAME"
  clean
  if [ $CODE = 1 ]; then status done test "The file is ready, but some small files could not be read."; else status done test "The file is ready."; fi
  echo "Whole backup done: $NAME"
}

# The start of the box: the app (user 1000) may only write into "ask".
mkdir -p "$BOX/ask" "$BOX/out"
chown 1000:1000 "$BOX/ask" 2>/dev/null
chmod 700 "$BOX/ask"; chmod 755 "$BOX" "$BOX/out"
ID="" FILE="" WITH_PHOTOS="" STARTED=""
clean
rm -rf "$BOX/ask/request" # a half request from before a restart
# It was cut off in the middle (a restart): say so, else the screen waits for ever.
grep -q '^state=working' "$BOX/out/status" 2>/dev/null && status failed zip "It was stopped in the middle. Please try again."

while true; do
  date +%s > "$BOX/out/alive" # the app shows the button only when this script works
  [ -f "$BOX/ask/request/id" ] && [ ! -L "$BOX/ask/request" ] && make_file
  if [ -e "$BOX/ask/delete" ]; then
    rm -rf "$BOX/ask/delete"; rm -f "$BOX"/out/*.zip; FILE=""; status idle "" ""
  fi
  # The file is not kept for long: it holds everything.
  if [ -n "$(find "$BOX/out" -maxdepth 1 -name '*.zip' -mmin +$((KEEP_HOURS * 60)) 2>/dev/null)" ]; then
    rm -f "$BOX"/out/*.zip; FILE=""; status idle "" ""
  fi
  sleep 2
done
