#!/bin/sh
# Runs when the app box (container) starts.
set -e
# SETTINGS_KEY locks (encrypts) secrets typed in Settings, like the Twilio token. Without it, the token cannot be saved.
# If the .env file has none (the demo never reads .env), make one once and keep it in the "secrets" folder,
# so it stays the same after a restart or an update.
if [ -z "${SETTINGS_KEY:-}" ]; then
  KEY_FILE="${SETTINGS_KEY_FILE:-/app/secrets/settings-key}"
  if [ ! -s "$KEY_FILE" ]; then
    mkdir -p "$(dirname "$KEY_FILE")"
    node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))" > "$KEY_FILE"
    chmod 600 "$KEY_FILE"
    echo "CargoMS: made a new SETTINGS_KEY in $KEY_FILE"
  fi
  SETTINGS_KEY="$(cat "$KEY_FILE")"
  export SETTINGS_KEY
fi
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
