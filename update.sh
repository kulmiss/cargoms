#!/usr/bin/env bash
# Update CargoMS on the cloud server (VPS). Run it in the cargoms folder:  bash update.sh
# 1. makes a fresh backup first   2. gets the newest code   3. builds and restarts   4. checks that the app answers
set -euo pipefail
cd "$(dirname "$0")"
C="docker compose -f docker-compose.yml -f docker-compose.server.yml"

echo "1/4 Making a backup first..."
if $C ps --status running --services 2>/dev/null | grep -qx backup; then
  $C exec -T backup env ONCE=1 sh /backup.sh || { echo "The backup did not work. Nothing was changed. Fix the backup first."; exit 1; }
  grep -q '"ok":true' backups/last-backup.json || { echo "The backup did not work. Nothing was changed. Fix the backup first."; exit 1; }
else
  echo "    The backup box is not running (first start?). No backup made."
fi

echo "2/4 Getting the newest code..."
git pull --ff-only

echo "3/4 Building and restarting (a few minutes)..."
$C up -d --build

echo "4/4 Waiting for the app..."
for _ in $(seq 1 90); do
  if $C exec -T app node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
    echo "CargoMS is updated and working."
    exit 0
  fi
  sleep 2
done
echo "The app does not answer yet. Look at the log:  $C logs --tail 50 app"
exit 1
