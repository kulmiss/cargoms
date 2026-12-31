#!/usr/bin/env bash
# Puts a full backup (the zip file of the button "Make a backup file") back on a NEW, EMPTY computer or server.
# First open the zip file:   7z x full-backup_....zip      then run, in the same folder:
#   bash code/restore-everything.sh               put everything back into the new folder "cargoms"
#   bash code/restore-everything.sh --practice    a copy only to try: it opens on this computer and sends no messages
#   ... --to /path/cargoms                        another place for the new folder
# It never writes over a system or data that is there already: then it stops and changes nothing.
set -euo pipefail
BACKUP="$(cd "$(dirname "$0")/.." && pwd)"
TO="$PWD/cargoms" PRACTICE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --practice) PRACTICE=1;;
    --to) TO="${2:?Please give a folder after --to}"; shift;;
    *) echo "Unknown word: $1"; exit 1;;
  esac
  shift
done
stop() { echo; echo "STOPPED: $1"; exit 1; }

for F in database/cargoms.dump code/docker-compose.yml; do
  [ -f "$BACKUP/$F" ] || stop "$BACKUP/$F is not there. Did you open the whole zip file with 7-Zip?"
done
docker info > /dev/null 2>&1 || stop "Docker is not running on this computer. Install it, or start it."
[ -e "$TO" ] && stop "The folder $TO is there already. Use another one:  --to /path/other-name"
# Docker names the data after the folder. Data with this name can be a real system.
NAME="$(basename "$TO" | tr 'A-Z' 'a-z' | tr -cd 'a-z0-9_-')"
export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-$NAME}"
[ -z "$(docker volume ls -q --filter "name=^${COMPOSE_PROJECT_NAME}_dbdata$")" ] \
  || stop "This computer has data of a system with the name \"$COMPOSE_PROJECT_NAME\". Nothing was changed. Use another folder name:  --to /path/other-name"

# Another CargoMS on this computer uses the same doors (ports). Two can not run at the same time.
[ -z "$(docker ps -q --filter publish=3000 --filter publish=5432)" ] \
  || stop "Another system is running on this computer. Stop it first, in its folder:  docker compose stop"

echo "1/5 Copying the code to $TO ..."
mkdir -p "$TO"
cp -a "$BACKUP/code/." "$TO/"
mkdir -p "$TO/control/in" "$TO/control/out" "$TO/backups"
rm -f "$TO"/control/out/{status,closed,alive} # these belong to the old computer
cd "$TO"
# A zip file does not always keep which files are programs. Git must not see that as a change.
[ -d .git ] && git config core.fileMode false 2>/dev/null || true
if [ -f "$BACKUP/secrets/.env" ]; then
  (umask 077; cp "$BACKUP/secrets/.env" .env); chmod 600 .env
else
  echo "    There is no .env file in the backup. The normal values are used."
  touch .env
fi
set_env() { # set_env NAME VALUE : the last line with a name counts, so the old line is taken out
  grep -v "^$1=" .env > .env.new || true
  printf '%s="%s"\n' "$1" "$2" >> .env.new
  cat .env.new > .env; rm -f .env.new
}
if [ -n "$PRACTICE" ]; then
  # Only a copy: it opens on this computer. All keys for messages are taken out, so no customer gets a message
  # from it. The keys that were typed in Settings can not be opened either, because SETTINGS_KEY is a new one.
  # And it does not write into the real second backup place, or into the real photo place in the cloud.
  set_env APP_URL "http://localhost:3000"; set_env TRUST_PROXY "false"; set_env STORAGE "local"
  for K in DOMAIN DEMO_DOMAIN WWW_DOMAIN SETTINGS_KEY TWILIO_ACCOUNT_SID TWILIO_AUTH_TOKEN TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID \
    HEARTBEAT_URL CRON_SECRET BACKUP_COPY_DIR BACKUP_S3_BUCKET \
    S3_ENDPOINT S3_BUCKET S3_ACCESS_KEY S3_SECRET_KEY; do set_env "$K" ""; done
fi
C="docker compose -f docker-compose.yml"
grep -Eq '^DOMAIN="?[A-Za-z0-9]' .env && C="$C -f docker-compose.server.yml"

echo "2/5 Building (5 to 10 minutes the first time)..."
$C build app backup
$C up -d --no-build db
for _ in $(seq 1 90); do $C exec -T db sh /db-ready.sh > /dev/null 2>&1 && break; sleep 1; done

echo "3/5 Putting the database back..."
cp "$BACKUP/database/cargoms.dump" backups/cargoms_0000-restore.dump
$C run --rm --no-deps -T --entrypoint sh -e TARGET_DB=cargoms backup /restore.sh cargoms_0000-restore.dump < /dev/null \
  || stop "The database could not be put back. Look at the text above."
rm -f backups/cargoms_0000-restore.dump

echo "4/5 Putting the photos and the settings key back..."
if [ -d "$BACKUP/photos" ]; then
  tar -cf - -C "$BACKUP/photos" . | $C run --rm --no-deps -T --entrypoint sh backup -c 'tar -xf - -C /uploads --no-same-owner'
else
  echo "    There are no photos in this backup."
fi
if [ -z "$PRACTICE" ] && [ -f "$BACKUP/secrets/settings-key" ]; then
  $C run --rm --no-deps -T --user root --entrypoint sh app -c 'mkdir -p /app/secrets && cat > /app/secrets/settings-key && chown -R node:node /app/secrets && chmod 600 /app/secrets/settings-key' < "$BACKUP/secrets/settings-key"
fi

echo "5/5 Starting..."
$C up -d --no-build
for _ in $(seq 1 300); do
  if $C exec -T app node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2> /dev/null; then
    ADDRESS="$(sed -n 's/^APP_URL="\{0,1\}\([^" ]*\).*/\1/p' .env | tail -1)"
    DOMAIN_NOW="$(sed -n 's/^DOMAIN="\{0,1\}\([^" ]*\).*/\1/p' .env | tail -1)"
    [ -n "$DOMAIN_NOW" ] && ADDRESS="https://$DOMAIN_NOW"
    echo
    echo "Everything is back. Open ${ADDRESS:-http://localhost:3000} and log in with your normal phone number and password."
    if [ -z "$PRACTICE" ]; then
      echo "- Turn the OLD system off. Two systems with the same keys send every message two times."
      echo "- For the button \"Update now\", run one time:  cd $TO && bash update-helper.sh install"
    fi
    echo "- The opened backup in $BACKUP holds all data and keys. Delete it when all is good."
    exit 0
  fi
  sleep 2
done
stop "The system does not answer yet. Look at the log:  cd $TO && $C logs --tail 50 app"
