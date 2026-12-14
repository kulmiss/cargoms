#!/bin/sh
# Runs when the app box (container) starts.
set -e
echo "CargoMS: updating the database..."
npx prisma migrate deploy
echo "CargoMS: base setup..."
npx tsx prisma/seed.ts
if [ "$DEMO_MODE" = "true" ]; then
  echo "CargoMS DEMO: adding demo data (only if empty)..."
  npx tsx prisma/seed-demo.ts || true
fi
echo "CargoMS: starting on port ${PORT:-3000}"
exec npx next start -p "${PORT:-3000}"
