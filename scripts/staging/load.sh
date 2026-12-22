#!/usr/bin/env bash
# SPEED TEST with many workers at the same time, on the staging copy (scripts/staging/run.sh first).
# 1. Makes the copy big, like years of work (about 100,000 items and 300,000 Activity Log rows).
# 2. Runs 50, then 100, then 200 workers at the same moment, each for 60 seconds, through HTTPS.
#    Each worker: save an item, open the list, search, open the item, scan it, open Home. No waiting.
#    (Real workers wait between clicks, so 200 here is like many more real workers.)
# 3. Writes the result to staging-backups/load-results.txt, with the memory of the app box.
# Use:  bash scripts/staging/load.sh          (USERS_LIST="50 100" and SECONDS_EACH=60 can be changed)
set -uo pipefail
cd "$(dirname "$0")/../.."
export DOMAIN="${STAGING_DOMAIN:-cargoms.localhost}" DEMO_DOMAIN="${STAGING_DEMO_DOMAIN:-demo.cargoms.localhost}" COMPOSE_PROJECT_NAME="cargoms-staging"
export DB_PASSWORD="${STAGING_DB_PASSWORD:-staging-db-pass-7Kq2}" # the same as run.sh
C="docker compose -f docker-compose.yml -f docker-compose.server.yml -f docker-compose.staging.yml"
OUT="staging-backups/load-results.txt"
export TEST_BASE_URL="https://$DOMAIN" TEST_DATABASE_URL="postgresql://postgres:$DB_PASSWORD@localhost:5433/cargoms_test"
export NODE_EXTRA_CA_CERTS="$PWD/staging-backups/all-ca.crt" NO_PROXY="${NO_PROXY:-},$DOMAIN" no_proxy="${no_proxy:-},$DOMAIN"
curl -sf --noproxy '*' --cacert staging-backups/caddy-root.crt "$TEST_BASE_URL/api/health" >/dev/null || { echo "Start the staging copy first: bash scripts/staging/run.sh"; exit 1; }

if [ "$($C exec -T db psql -U postgres -d cargoms_test -tAc 'SELECT count(*) FROM "Shipment"')" -lt 50000 ]; then
  echo "Making the copy big (a few minutes)..."
  $C exec -T db psql -U postgres -d cargoms_test -v copies=100 < scripts/perf/grow-data.sql >/dev/null || exit 1
  $C exec -T db psql -U postgres -d cargoms_test < scripts/perf/grow-activity.sql >/dev/null || exit 1
  $C exec -T db psql -U postgres -d cargoms_test -c "VACUUM ANALYZE" >/dev/null
fi
{
  echo "== Speed test on the staging copy ($(date -u +%Y-%m-%dT%H:%MZ)), through HTTPS (Caddy) =="
  echo "Data: $($C exec -T db psql -U postgres -d cargoms_test -tAc 'SELECT count(*) FROM "Shipment"') items, $($C exec -T db psql -U postgres -d cargoms_test -tAc 'SELECT count(*) FROM "Customer"') customers, $($C exec -T db psql -U postgres -d cargoms_test -tAc 'SELECT count(*) FROM "ActivityLog"') Activity Log rows"
  echo "Computer: $(nproc) CPU cores. The test workers run on the SAME computer, so real numbers are a bit better."
  echo "App memory before: $(docker stats --no-stream --format '{{.MemUsage}}' cargoms-staging-app-1)"
} | tee "$OUT"
for U in ${USERS_LIST:-50 100 200}; do
  echo "" | tee -a "$OUT"; echo "-- $U workers at the same time, ${SECONDS_EACH:-60} seconds --" | tee -a "$OUT"
  USERS=$U SECONDS=${SECONDS_EACH:-60} npx tsx scripts/perf/load-test.ts > /tmp/load-$U.log 2>&1
  grep -v '^JSON' /tmp/load-$U.log | grep -v "workers ready" | tee -a "$OUT"
  echo "App memory after: $(docker stats --no-stream --format '{{.MemUsage}} (CPU {{.CPUPerc}})' cargoms-staging-app-1)" | tee -a "$OUT"
done
curl -sf --noproxy '*' --cacert staging-backups/caddy-root.crt "$TEST_BASE_URL/api/health" >/dev/null && echo "After the test the app is still healthy." | tee -a "$OUT"
