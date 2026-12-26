#!/usr/bin/env bash
# FULL TEST on a safe copy of the real server ("staging").
# It starts the SAME setup as the real server (app + database + Caddy HTTPS + backup box),
# with its own separate data, fake SMS and demo data. Then it tests everything:
#   1. Server checks: HTTPS, health, big uploads blocked, backup and restore,
#      app restart keeps the data, the app comes back by itself after the database stops.
#   2. All API tests (about 300) and all browser tests, through HTTPS, like a real phone or PC.
#   3. The demo website: a full normal day (save, batch, scan, give to receiver).
# Your real data is never touched: the copy has its own name (cargoms-staging) and its own disk.
#
# Use (Linux, Mac, or Windows with WSL / Git Bash; Docker must be running):
#   bash scripts/staging/run.sh             build, start, test, and keep the copy running
#   STOP=1 bash scripts/staging/run.sh      the same, then stop the copy and delete its data
#   SKIP_BUILD=1 ...                        use the app image that is already built
#   SKIP_SUITES=1 ...                       only the server checks (fast, about 3 minutes)
# After it runs you can open the copy in your browser: https://cargoms.localhost (password demo1234).
set -uo pipefail
cd "$(dirname "$0")/../.."

export DOMAIN="${STAGING_DOMAIN:-cargoms.localhost}" DEMO_DOMAIN="${STAGING_DEMO_DOMAIN:-demo.cargoms.localhost}"
export COMPOSE_PROJECT_NAME="cargoms-staging"
# A real (not "postgres") database password, like on the real server. The tests check that it is used.
export DB_PASSWORD="${STAGING_DB_PASSWORD:-staging-db-pass-7Kq2}"
# The backup files are locked with a password here, like they should be on the real server.
export BACKUP_PASSWORD="${STAGING_BACKUP_PASSWORD:-staging-backup-pass-4Tz9}"
C="docker compose -f docker-compose.yml -f docker-compose.server.yml -f docker-compose.staging.yml"
BASE="https://$DOMAIN"
DEMO="https://$DEMO_DOMAIN"
RESULTS="staging-backups/results.txt"
PASS=0; FAIL=0
mkdir -p staging-backups
: > "$RESULTS"
say() { echo "$*" | tee -a "$RESULTS"; }
check() { # check "name" command...
  local name="$1"; shift
  if "$@" >/tmp/staging-check.log 2>&1; then PASS=$((PASS + 1)); say "OK    $name"
  else FAIL=$((FAIL + 1)); say "FAIL  $name"; sed 's/^/        /' /tmp/staging-check.log | tail -15 | tee -a "$RESULTS"; fi
}
wait_for() { # wait_for seconds command...
  local s="$1"; shift
  for _ in $(seq 1 "$s"); do "$@" >/dev/null 2>&1 && return 0; sleep 1; done
  return 1
}
psql_db() { $C exec -T db psql -U postgres -d "${2:-cargoms_test}" -tAc "$1"; }

# The test computer must find the copy by its name, without the internet.
for h in "$DOMAIN" "$DEMO_DOMAIN"; do
  getent hosts "$h" >/dev/null 2>&1 || echo "127.0.0.1 $h" | sudo tee -a /etc/hosts >/dev/null
done
export NO_PROXY="${NO_PROXY:-},$DOMAIN,$DEMO_DOMAIN" no_proxy="${no_proxy:-},$DOMAIN,$DEMO_DOMAIN"

say "== CargoMS full test on a staging copy ($(date -u +%Y-%m-%dT%H:%MZ)) =="
say "Code: $(git rev-parse --short HEAD 2>/dev/null) on $(git branch --show-current 2>/dev/null)"

# ---------- Start a fresh copy ----------
$C down -v --remove-orphans >/dev/null 2>&1
rm -rf staging-backups/*.dump staging-backups/*.tar.gz staging-backups/*.gpg staging-backups/last-backup.json staging-backups/second-copy
mkdir -p staging-backups/second-copy
if [ -z "${SKIP_BUILD:-}" ]; then
  echo "Building the app and backup images (a few minutes)..."
  $C build app backup || { say "FAIL  build the app and backup images"; exit 1; }
fi
$C up -d db || exit 1
wait_for 60 $C exec -T db pg_isready -U postgres || { say "FAIL  database did not start"; exit 1; }
sleep 2
psql_db "CREATE DATABASE cargoms_test" postgres >/dev/null
echo "Filling the copy with demo data..."
$C run --rm --no-deps -e DEMO_MODE=true app sh -c "npx prisma migrate deploy >/dev/null && npx tsx prisma/seed-demo.ts" >/tmp/staging-seed.log 2>&1 \
  || { say "FAIL  fill demo data"; tail -20 /tmp/staging-seed.log; exit 1; }
# Owner and super admin need the authenticator app. Give them the known TEST secret (tests/api/helpers.ts).
psql_db "UPDATE \"User\" SET \"totpSecret\" = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', \"totpOnAt\" = now() WHERE \"roleId\" IN (SELECT id FROM \"Role\" WHERE key IN ('owner', 'super_admin'))" >/dev/null

echo "Starting app, demo website, Caddy (HTTPS) and backup box..."
# On GitHub another program sometimes holds port 443 for a moment, and Caddy could not start. Say who, wait, try again.
started=""
for try in 1 2 3 4 5 6; do
  $C up -d --no-build && { started=1; break; }
  echo "Start $try did not work. Programs on ports 80 and 443:"
  sudo -n ss -Htanp '( sport = :80 or sport = :443 )' 2>/dev/null || true
  sleep 10
done
[ -n "$started" ] || { say "FAIL  start the copy (is port 80 or 443 in use?)"; exit 1; }
wait_for 60 $C exec -T caddy test -f /data/caddy/pki/authorities/local/root.crt
$C cp caddy:/data/caddy/pki/authorities/local/root.crt staging-backups/caddy-root.crt >/dev/null 2>&1
CA="$PWD/staging-backups/caddy-root.crt"
cat "${NODE_EXTRA_CA_CERTS:-/dev/null}" "$CA" > staging-backups/all-ca.crt 2>/dev/null
export NODE_EXTRA_CA_CERTS="$PWD/staging-backups/all-ca.crt"
health() { curl -sf --noproxy '*' --cacert "$CA" "$1/api/health"; }
wait_for 240 health "$BASE" || { say "FAIL  the app did not start"; $C logs --tail 40 app; exit 1; }
wait_for 240 health "$DEMO" || { say "FAIL  the demo website did not start"; $C logs --tail 40 demo; exit 1; }

# ---------- 1. Server checks ----------
say ""; say "-- 1. Server checks --"
check "Health page answers over HTTPS" bash -c "health() { curl -sf --noproxy '*' --cacert '$CA' \"\$1/api/health\"; }; health $BASE | grep -q '\"ok\":true'"
check "Plain http goes to https" bash -c "curl -s --noproxy '*' -o /dev/null -w '%{http_code} %{redirect_url}' http://$DOMAIN/login | grep -Eq '^30[18] https://$DOMAIN/login'"
check "Login page loads over HTTPS" bash -c "curl -sf --noproxy '*' --cacert '$CA' $BASE/login | grep -qi '<html'"
check "Safety headers are sent" bash -c "curl -sI --noproxy '*' --cacert '$CA' $BASE/login | grep -qi 'x-content-type-options: nosniff'"
check "The app does not run as root" bash -c "$C exec -T app sh -c 'grep -q \"^Uid:[[:space:]]*1000\" /proc/1/status'"
check "The app can not change its own program files" bash -c "! $C exec -T -u node app sh -c 'touch /app/package.json || touch /app/src/x || touch /app/.next/server/x'"
check "Very big upload (9 MB) is blocked by Caddy" bash -c "head -c 9000000 /dev/zero | curl -s --noproxy '*' --cacert '$CA' -o /dev/null -w '%{http_code}' -X POST --data-binary @- $BASE/api/v1/uploads | grep -q 413"
check "Database is not open to the internet (only this computer)" bash -c "$C port db 5432 | grep -q '^127.0.0.1:'"
check "Database uses the password from .env (DB_PASSWORD)" bash -c "docker run --rm --network ${COMPOSE_PROJECT_NAME}_default -e PGPASSWORD='$DB_PASSWORD' postgres:16 psql -h db -U postgres -d postgres -tAc 'SELECT 1' | grep -q 1"
check "The old easy password 'postgres' is refused" bash -c "! docker run --rm --network ${COMPOSE_PROJECT_NAME}_default -e PGPASSWORD=postgres postgres:16 psql -h db -U postgres -d postgres -tAc 'SELECT 1'"
check "Wrong password is refused" bash -c "curl -s --noproxy '*' --cacert '$CA' -H 'content-type: application/json' -d '{\"phone\":\"+251911000011\",\"password\":\"wrong-pass\"}' $BASE/api/v1/auth/login -o /dev/null -w '%{http_code}' | grep -Eq '^4'"

echo "Making a backup..."
check "Backup of database and photos works" bash -c "$C exec -T backup env ONCE=1 sh /backup.sh && ls staging-backups/cargoms_test_*.dump.gpg && grep -q '\"ok\":true' staging-backups/last-backup.json"
check "Backup files are locked with the password (no open file is left)" bash -c "grep -q '\"locked\":true' staging-backups/last-backup.json && ! ls staging-backups/*.dump staging-backups/*.tar.gz 2>/dev/null | grep -q . && ! $C exec -T backup pg_restore --list /backups/\$(ls staging-backups | grep '^cargoms_test_.*dump.gpg' | tail -1)"
check "Second copy of the backup is made in the other folder" bash -c "ls staging-backups/second-copy/cargoms_test_*.dump.gpg && ls staging-backups/second-copy/photos-uploads_*.tar.gz.gpg && grep -q '\"copy\":\"ok\"' staging-backups/last-backup.json"
check "App sees the good backup" bash -c "health() { curl -sf --noproxy '*' --cacert '$CA' \"\$1/api/health\"; }; health $BASE | grep -q '\"backup\":\"ok\"' && health $BASE | grep -q '\"backupCopy\":\"ok\"'"
DUMP=$(ls -t staging-backups/cargoms_test_*.dump.gpg 2>/dev/null | head -1 | xargs -r basename)
BEFORE=$(psql_db 'SELECT count(*) FROM "Shipment"')
check "Restore with a wrong password is refused and changes nothing" bash -c "! $C exec -T -e TARGET_DB=restore_check -e BACKUP_PASSWORD=wrong-pass backup sh /restore.sh $DUMP && ! $C exec -T db psql -U postgres -lqt | grep -q restore_check"
check "Restore puts the locked backup back (into a spare database)" bash -c "$C exec -T -e TARGET_DB=restore_check backup sh /restore.sh $DUMP && [ \"\$($C exec -T db psql -U postgres -d restore_check -tAc 'SELECT count(*) FROM \"Shipment\"')\" = '$BEFORE' ]"
psql_db "DROP DATABASE IF EXISTS restore_check" postgres >/dev/null

check "App restart keeps all data" bash -c "$C restart app >/dev/null && for i in \$(seq 1 180); do curl -sf --noproxy '*' --cacert '$CA' $BASE/api/health >/dev/null && break; sleep 1; done && [ \"\$($C exec -T db psql -U postgres -d cargoms_test -tAc 'SELECT count(*) FROM \"Shipment\"')\" = '$BEFORE' ]"
$C stop db >/dev/null 2>&1
check "When the database stops, health says 'not OK' (503)" bash -c "sleep 3; curl -s --noproxy '*' --cacert '$CA' -o /dev/null -w '%{http_code}' $BASE/api/health | grep -q 503"
$C start db >/dev/null 2>&1
check "When the database is back, the app works again by itself" bash -c "for i in \$(seq 1 90); do curl -sf --noproxy '*' --cacert '$CA' $BASE/api/health | grep -q '\"ok\":true' && exit 0; sleep 1; done; exit 1"
check "When the database is back, the demo website works again by itself" bash -c "for i in \$(seq 1 90); do curl -sf --noproxy '*' --cacert '$CA' $DEMO/api/health | grep -q '\"ok\":true' && exit 0; sleep 1; done; exit 1"
check "Demo website: a full normal day (save, batch, scan, hand over)" node scripts/smoke.mjs "$DEMO"

# ---------- 2. All test suites through HTTPS ----------
if [ -z "${SKIP_SUITES:-}" ]; then
  export TEST_BASE_URL="$BASE" TEST_DATABASE_URL="postgresql://postgres:$DB_PASSWORD@localhost:5433/cargoms_test"
  export DATABASE_URL="$TEST_DATABASE_URL" FAKE_TWILIO_HOST=0.0.0.0 TEST_IGNORE_HTTPS_ERRORS=1
  export TEST_BACKUP_DIR="$PWD/staging-backups" # tests/api/telegram-backup.test.ts writes its test backups here
  say ""; say "-- 2. All API tests through HTTPS --"
  npx vitest run --config vitest.api.config.mts 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | tee /tmp/staging-api.log | tail -5 # sed: no colors (GitHub adds them)
  if grep -Eq "Tests +[0-9]+ passed" /tmp/staging-api.log && ! grep -Eq "Tests .*failed" /tmp/staging-api.log; then PASS=$((PASS + 1)); say "OK    API tests: $(grep -E '^ +Tests' /tmp/staging-api.log | tr -s ' ')"
  else FAIL=$((FAIL + 1)); say "FAIL  API tests: $(grep -E '^ +Tests' /tmp/staging-api.log | tr -s ' ')"; grep -E "FAIL|✗|×" /tmp/staging-api.log | head -20 | tee -a "$RESULTS"; fi
  say ""; say "-- 3. All browser tests through HTTPS (computer, phone, small phone, tablet) --"
  npx playwright test --trace off --reporter=line 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | tee /tmp/staging-e2e.log | tail -5
  if grep -Eq "[0-9]+ passed" /tmp/staging-e2e.log && ! grep -Eq "[0-9]+ failed" /tmp/staging-e2e.log; then PASS=$((PASS + 1)); say "OK    Browser tests: $(grep -E '[0-9]+ passed' /tmp/staging-e2e.log | tail -1 | tr -s ' ')"
  else FAIL=$((FAIL + 1)); say "FAIL  Browser tests"; grep -E "failed|✘|\) \[" /tmp/staging-e2e.log | head -20 | tee -a "$RESULTS"; fi
fi

say ""; say "== Result: $PASS OK, $FAIL failed =="
$C ps --format '{{.Service}}: {{.Status}}' | tee -a "$RESULTS"
if [ -n "${STOP:-}" ]; then $C down -v >/dev/null 2>&1; echo "The staging copy is stopped and its data is deleted.";
else echo "The staging copy is still running. Open $BASE (or $DEMO). Stop it: $C down -v"; fi
[ "$FAIL" = 0 ]
