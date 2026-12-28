#!/bin/sh
# Runs when the app box (container) starts.
set -e
# The app does not run as "root" (the user who may do everything). If an attacker ever breaks into the app, they are
# only the small user "node": they can not change the program files. Root is used only here, to give "node" its folders
# (photos, the settings key and the notes for the update helper), also on a computer that has files from before.
if [ "$(id -u)" = 0 ] && id node > /dev/null 2>&1 && command -v setpriv > /dev/null; then
  for DIR in "${UPLOAD_DIR:-/app/uploads}" "$(dirname "${SETTINGS_KEY_FILE:-/app/secrets/settings-key}")" ${CONTROL_DIR:+"$CONTROL_DIR/in"}; do
    mkdir -p "$DIR"
    find "$DIR" ! -user node -exec chown -h node:node {} +
  done
  export HOME=/home/node
  exec setpriv --reuid=node --regid=node --init-groups --no-new-privs sh "$0" "$@"
fi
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
