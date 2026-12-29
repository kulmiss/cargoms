#!/usr/bin/env bash
# TEST OF THE BUTTONS "Update now" AND "Make a backup file", with real Docker boxes and a pretend GitHub (a folder).
# Your real data is never touched: it works in its own new folder, with its own name and data.
# It needs the doors (ports) 3000, 3001 and 5432, so stop your own system first.
#   bash scripts/staging/update-test.sh          about 10 minutes. At the end it deletes its own data.
#   KEEP=1 ...                                   keep everything, to look at it
#   PREPARE=/path/script ...                     runs inside the test code first (for a computer without the internet)
# What it tests:
#   1. a version that can not be built: the system stays open and nothing changes
#   2. a good version with a database change: the data stays, and the change is there
#   3. a broken version that DELETES data and then does not start: the old code and all data come back
#   3b. the same, but the system was switched off before the update
#   4. the power goes out in the middle of an update: the helper brings the old version back
#   5. nobody can save while the system is closed
#   6. the helper takes only known words from the website, never a command
#   7. the zip file: locked, complete, and everything can be put back on an empty system
set -uo pipefail
cd "$(dirname "$0")/../.."
SOURCE="$PWD"
DIR="$(mktemp -d)"
SITE="$DIR/cargoms-updatetest" DEV="$DIR/dev" BACK="$DIR/cargoms-restoretest"
SEVEN="${SEVEN:-$(command -v 7zz || command -v 7z)}"
PASS=0 FAIL=0
unset COMPOSE_PROJECT_NAME
export UPDATE_MIN_GB=1 UPDATE_CLOSE_WAIT=5 UPDATE_WAIT=400
check() { local n="$1"; shift; if "$@" > "$DIR/check.log" 2>&1; then PASS=$((PASS + 1)); echo "OK    $n"; else FAIL=$((FAIL + 1)); echo "FAIL  $n"; tail -8 "$DIR/check.log" | sed 's/^/        /'; fi; }
die() { echo "STOPPED: $1"; FAIL=$((FAIL + 1)); exit 1; }
end() {
  [ -n "${HELPER:-}" ] && kill "$HELPER" 2> /dev/null
  if [ -z "${KEEP:-}" ]; then
    [ -d "$SITE" ] && (cd "$SITE" && docker compose down -v > /dev/null 2>&1)
    [ -d "$BACK" ] && (cd "$BACK" && docker compose down -v > /dev/null 2>&1)
  fi
  echo; echo "== Result: $PASS OK, $FAIL failed ==   (files: $DIR)"
}
trap end EXIT
[ -n "$SEVEN" ] || die "Please install 7-Zip first (sudo apt install p7zip-full)."
[ -z "$(docker ps -q --filter publish=3000 --filter publish=5432)" ] || die "Another system runs on port 3000 or 5432. Stop it first."

git_() { git -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false "$@"; }
sql() { (cd "$SITE" && docker compose exec -T db psql -U postgres -d cargoms -tAc "$1"); }
out() { sed -n "s/^$1=//p" "$SITE/control/out/$2"; }
data_ok() { [ "$(sql "SELECT value->>'text' FROM \"Setting\" WHERE key = '_updatetest'")" = "my data" ]; }
health() { curl -sf --noproxy '*' http://localhost:3000/api/health; }
push() { git_ -C "$DEV" add -A && git_ -C "$DEV" commit -qm "Merge pull request #$1 from test/x" -m "$2" && git -C "$DEV" push -q origin HEAD:main; git -C "$DEV" rev-parse HEAD; }

echo "== Making the test copy =="
git init -q --bare "$DIR/github.git"
mkdir "$DEV" && git ls-files -co --exclude-standard -z | (while IFS= read -r -d '' f; do [ -e "$f" ] && printf '%s\0' "$f"; done) | tar --null -T - -cf - | tar -xf - -C "$DEV"
git -C "$DEV" init -q -b main && git -C "$DEV" remote add origin "$DIR/github.git"
[ -n "${PREPARE:-}" ] && { (cd "$DEV" && bash "$PREPARE") || die "PREPARE did not work"; }
V1="$(push 1 'First version')"
git clone -q -b main "$DIR/github.git" "$SITE" || die "clone"
cd "$SITE" || exit 1
printf 'SUPERADMIN_PHONE="+251900000000"\nSUPERADMIN_PASSWORD="a-test-password-1"\nDB_PASSWORD="updatetest-1"\nBACKUP_PASSWORD="backup-lock-test-1"\nMY_SECRET="find me in the zip"\n' > .env
docker compose build app backup > "$DIR/build.log" 2>&1 || { tail -30 "$DIR/build.log"; die "the first build"; }
docker compose up -d --no-build > /dev/null 2>&1 || die "the first start"
for _ in $(seq 1 180); do health > /dev/null && break; sleep 1; done
health > /dev/null || { docker compose logs --tail 40 app; die "the app did not start"; }
sql "INSERT INTO \"Setting\" (key, value, \"updatedAt\") VALUES ('_updatetest', '{\"text\":\"my data\"}', now())" > /dev/null
docker compose exec -T -u node app sh -c 'mkdir -p /app/uploads/items/2026-12 && echo photo > /app/uploads/items/2026-12/a.jpg'
bash update-helper.sh run > "$DIR/helper.log" 2>&1 & HELPER=$!

echo; echo "== The helper =="
for _ in $(seq 1 60); do [ -f control/out/version ] && break; sleep 1; done
check "The helper looks for a new version by itself: there is none" bash -c "grep -q '^current=$V1' control/out/version && grep -q '^newest=$V1' control/out/version"
app_note() { docker compose exec -T -u node app sh -c 'cat > /control/in/request.part && mv /control/in/request.part /control/in/request'; }
app_note <<< $'id=bad-1\naction=update; touch /tmp/cargoms-bad\nversion=$(touch /tmp/cargoms-bad)'
sleep 5
app_note <<< $'id=bad-2\naction=update\nversion=--recover'
sleep 5
check "A bad note from the website runs nothing" bash -c "! test -e /tmp/cargoms-bad && [ ! -e control/out/status ] && [ \"\$(git rev-parse HEAD)\" = $V1 ]"
check "The app can not write the answers of the helper" bash -c "! docker compose exec -T -u root app sh -c 'touch /control/out/closed'"
check "The app can not see Docker" bash -c "! docker compose exec -T -u root app sh -c 'ls /var/run/docker.sock'"

echo; echo "== 1. A version that can not be built =="
printf 'FROM scratch\nCOPY this-file-is-not-there /\n' > "$DEV/Dockerfile.bad"; cp "$DEV/Dockerfile" "$DIR/Dockerfile.good"; cp "$DEV/Dockerfile.bad" "$DEV/Dockerfile"
V2="$(push 2 'Can not be built')"
BOX="$(docker compose ps -q app)"
bash update.sh > "$DIR/update-1.log" 2>&1; CODE=$?
check "It says that it did not work" bash -c "[ $CODE != 0 ] && grep -q '^state=failed' control/out/status"
check "The old code is back, and the app was never stopped" bash -c "[ \"\$(git rev-parse HEAD)\" = $V1 ] && [ \"\$(docker compose ps -q app)\" = $BOX ] && [ ! -e control/out/closed ]"

echo; echo "== 2. A good version with a database change (by the note of the button) =="
cp "$DIR/Dockerfile.good" "$DEV/Dockerfile"
mkdir -p "$DEV/prisma/migrations/20991231000000_test_good"
echo 'CREATE TABLE "UpdateTest" (id int primary key); INSERT INTO "UpdateTest" VALUES (7);' > "$DEV/prisma/migrations/20991231000000_test_good/migration.sql"
V3="$(push 3 'A new table for the test')"
app_note <<< $'id=look-1\naction=check'
for _ in $(seq 1 30); do grep -q "^newest=$V3" control/out/version && break; sleep 1; done
check "The list shows what is new" grep -q 'A new table for the test' control/out/news
app_note <<< "id=press-1
action=update
version=$V3"
SAW=""
for _ in $(seq 1 600); do
  if [ -z "$SAW" ] && [ -e control/out/closed ]; then
    A="$(curl -s --noproxy '*' -m 5 -X POST -H 'content-type: application/json' -d '{}' -w ' %{http_code}' http://localhost:3000/api/v1/auth/login)"
    case "$A" in *"being updated"*503) SAW=1;; esac
  fi
  [ "$(out id status)" = press-1 ] && case "$(out state status)" in done | failed | stuck) break;; esac
  sleep 1
done
check "The update is done" grep -q '^state=done' control/out/status
check "The new version runs" bash -c "[ \"\$(git rev-parse HEAD)\" = $V3 ] && curl -sf --noproxy '*' http://localhost:3000/api/health"
check "The database change is there" test "$(sql 'SELECT id FROM "UpdateTest"')" = 7
check "The data is still there" data_ok
check "Nobody could save while the system was closed" test -n "$SAW"
# The app looks at the file "closed" one time each second (src/lib/updating.ts), so it may need a moment to see that it is gone.
check "The system is open again" bash -c "[ ! -e control/out/closed ] && for i in 1 2 3 4 5; do curl -s --noproxy '*' -X POST -H 'content-type: application/json' -d '{}' -o /dev/null -w '%{http_code}' http://localhost:3000/api/v1/auth/login | grep -q 400 && exit 0; sleep 1; done; exit 1"

echo; echo "== 3. A broken version that deletes data =="
mkdir -p "$DEV/prisma/migrations/20991231000001_test_bad"
echo 'DELETE FROM "Setting"; DROP TABLE "UpdateTest";' > "$DEV/prisma/migrations/20991231000001_test_bad/migration.sql"
sed -i 's/^echo "CargoMS: base setup..."/echo "broken on purpose"; exit 1/' "$DEV/docker/start.sh"
V4="$(push 4 'Broken')"
# In a real terminal ("script" makes one), like a person who types it. There it once hung, and with the button it did not.
exec 7< <(tail -f /dev/null --pid=$$) # a keyboard where nobody types
script -qec "bash update.sh" /dev/null > "$DIR/update-3.log" 2>&1 <&7; CODE=$?
exec 7<&-
check "It says that it did not work" bash -c "[ $CODE != 0 ] && grep -q '^state=failed' control/out/status"
check "The new version had really started and changed the database" grep -q 'Putting cargoms_.* back into the database cargoms' "$DIR/update-3.log"
check "The old code is back and works" bash -c "[ \"\$(git rev-parse HEAD)\" = $V3 ] && curl -sf --noproxy '*' http://localhost:3000/api/health && [ ! -e control/out/closed ]"
check "All data is back" bash -c "[ '$(sql 'SELECT id FROM "UpdateTest"')' = 7 ]"
check "Our own setting is back" data_ok

echo; echo "== 3b. The same broken version, but now the system was switched off first (stop.bat) =="
# stop.bat removes the boxes, but not the data. The update must see that there is data, and copy it first.
sql 'UPDATE "UpdateTest" SET id = 8' > /dev/null
docker compose down > /dev/null 2>&1
bash update.sh > "$DIR/update-3b.log" 2>&1; CODE=$?
check "It made a full backup first" grep -q 'Making a full backup' "$DIR/update-3b.log"
check "It says that it did not work, and the old code works" bash -c "[ $CODE != 0 ] && [ \"\$(git rev-parse HEAD)\" = $V3 ] && curl -sf --noproxy '*' http://localhost:3000/api/health"
check "The newest data is back, not an older copy" test "$(sql 'SELECT id FROM "UpdateTest"')" = 8
check "Our own setting is still there" data_ok

echo; echo "== 4. The power goes out in the middle =="
kill "$HELPER"; wait "$HELPER" 2> /dev/null
setsid bash update.sh > "$DIR/update-4.log" 2>&1 & CUT=$!
for _ in $(seq 1 400); do grep -q '^stage=started' control/own/running 2> /dev/null && break; sleep 0.5; done
for _ in $(seq 1 60); do docker compose logs app 2>&1 | grep -q 'broken on purpose' && break; sleep 1; done
kill -9 -- "-$CUT" 2> /dev/null; sleep 1
check "The system stays closed after the cut" test -e control/out/closed
check "A new update is refused until the old one is put right" bash -c "! bash update.sh"
bash update-helper.sh run >> "$DIR/helper.log" 2>&1 & HELPER=$!
for _ in $(seq 1 300); do [ ! -e control/own/running ] && break; sleep 1; done
check "The helper brings the old version back by itself" bash -c "[ \"\$(git rev-parse HEAD)\" = $V3 ] && [ ! -e control/out/closed ] && curl -sf --noproxy '*' http://localhost:3000/api/health"
check "All data is back" data_ok

echo; echo "== 5. The zip file, and putting it back on an empty system =="
PW='zip pass & "word" 42'
printf '%s' "$PW" | docker compose exec -T -u node app sh -c 'R=/whole-backup/ask/request; mkdir -p $R/excel && cat > $R/password && touch $R/photos && echo x > $R/excel/shipments.xlsx && printf zip-1 > $R/id'
for _ in $(seq 1 200); do docker compose exec -T app cat /whole-backup/out/status 2> /dev/null | grep -Eq '^state=(done|failed)' && break; sleep 1; done
NAME="$(docker compose exec -T app cat /whole-backup/out/status | sed -n 's/^file=//p')"
check "The zip file is made" test -n "$NAME"
mkdir "$DIR/zip" && docker compose cp "app:/whole-backup/out/$NAME" "$DIR/zip/all.zip" > /dev/null 2>&1
check "Every file in it is locked with AES-256" bash -c "'$SEVEN' l -slt '$DIR/zip/all.zip' | grep -q 'AES-256' && ! '$SEVEN' l -slt '$DIR/zip/all.zip' | awk '/^Size = /{s=\$3} /^Encrypted = -/{if (s>0) print}' | grep -q ."
check "A wrong password does not open it" bash -c "! echo wrong-password-1 | '$SEVEN' t '$DIR/zip/all.zip'"
(cd "$DIR/zip" && printf '%s\n' "$PW" | "$SEVEN" x all.zip > "$DIR/unzip.log" 2>&1)
check "It has the database, photos, code, Excel lists, keys and the guide" bash -c "cd '$DIR/zip' && test -s database/cargoms.dump -a -s photos/items/2026-12/a.jpg -a -s code/package.json -a -d code/.git -a -s excel/shipments.xlsx -a -s secrets/settings-key -a -s READ-ME.txt && grep -q 'find me in the zip' secrets/.env"
check "The code part has no keys and no other backups in it" bash -c "cd '$DIR/zip/code' && test ! -e .env -a ! -e backups -a ! -e node_modules -a ! -e control/own"
check "The request with the password is gone" bash -c "! docker compose exec -T -u root app ls /whole-backup/ask/request"
check "It does not write over a system that is there" bash -c "! bash '$DIR/zip/code/restore-everything.sh' --to '$SITE'"
KEY="$(docker compose exec -T app cat /app/secrets/settings-key)"
kill "$HELPER"; wait "$HELPER" 2> /dev/null; HELPER=""
docker compose stop > /dev/null 2>&1
bash "$DIR/zip/code/restore-everything.sh" --to "$BACK" > "$DIR/restore.log" 2>&1; CODE=$?
[ $CODE = 0 ] || tail -20 "$DIR/restore.log"
check "Everything is put back on an empty system, and it works" bash -c "[ $CODE = 0 ] && curl -sf --noproxy '*' http://localhost:3000/api/health"
cd "$BACK" 2> /dev/null || die "no folder after the restore"
check "The data, the photo and the key are the same" bash -c "docker compose exec -T db psql -U postgres -d cargoms -tAc \"SELECT value->>'text' FROM \\\"Setting\\\" WHERE key = '_updatetest'\" | grep -q 'my data' && docker compose exec -T app cat /app/uploads/items/2026-12/a.jpg | grep -q photo && [ \"\$(docker compose exec -T app cat /app/secrets/settings-key)\" = '$KEY' ]"
check "The new system can be updated too (git is there, no changes)" bash -c "[ \"\$(git rev-parse HEAD)\" = $V3 ] && [ -z \"\$(git status --porcelain)\" ] && bash update.sh --check"
# The real start of the helper needs systemd and "sudo", so only on GitHub's test computer.
if [ -n "${CI:-}" ] && [ -d /run/systemd/system ]; then
  rm -f control/out/alive
  check "The helper can be installed, and it runs" bash -c "bash update-helper.sh install && for i in \$(seq 1 30); do [ -s control/out/alive ] && exit 0; sleep 1; done; bash update-helper.sh status; exit 1"
  check "The helper can be removed" bash -c "bash update-helper.sh remove && ! bash update-helper.sh status"
fi
[ "$FAIL" = 0 ]
