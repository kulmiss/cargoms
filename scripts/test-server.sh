#!/usr/bin/env bash
# Starts a fresh TEST copy of the app on port 3100 (or TEST_PORT):
#  - a separate test database, filled with the demo data (password demo1234)
#  - Twilio is FAKE: messages go to a small fake server on port 4010 (started by the tests)
# Used by "npm run test:api" and "npm run test:e2e", on your computer and on GitHub.
# Run "npm run build" first.
set -euo pipefail
case "${TEST_DATABASE_URL:-cargoms_test}" in *test*) ;; *) echo "TEST_DATABASE_URL must be a test database (its name must have 'test')."; exit 1;; esac
export DATABASE_URL="${TEST_DATABASE_URL:-postgresql://postgres:postgres@localhost:5432/cargoms_test}"
export SUPERADMIN_PHONE="+251900000000" SUPERADMIN_PASSWORD="demo1234" SUPERADMIN_NAME="Super Admin"
# Empty the TEST database (never point this at a real database), then make the tables.
echo "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;" | npx prisma db execute --stdin --url "$DATABASE_URL" >/dev/null
npx prisma migrate deploy >/dev/null
DEMO_MODE="true" npx tsx prisma/seed-demo.ts   # demo data only goes into the TEST database
# Owner and super admin need an authenticator app. Give them a known test secret
# (the same as TEST_TOTP_SECRET in tests/api/helpers.ts), so the tests can make codes.
echo "UPDATE \"User\" SET \"totpSecret\" = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', \"totpOnAt\" = now() WHERE \"roleId\" IN (SELECT id FROM \"Role\" WHERE key IN ('owner', 'super_admin'));" | npx prisma db execute --stdin --url "$DATABASE_URL" >/dev/null
PORT="${TEST_PORT:-3100}"
# TRUST_PROXY=true: the tests act like Caddy and send the visitor address in X-Forwarded-For.
export APP_URL="http://localhost:$PORT" TRUST_PROXY="true" DEMO_MODE="false" STORAGE="local" UPLOAD_DIR="${TMPDIR:-/tmp}/cargoms-test-uploads"
export TWILIO_ACCOUNT_SID="ACtest" TWILIO_AUTH_TOKEN="test-token" TWILIO_WHATSAPP_FROM="+14155238886" TWILIO_SMS_FROM="+15005550006"
export TWILIO_API_URL="http://127.0.0.1:4010"
# Telegram phone alerts are FAKE too (the same fake server plays Telegram).
export CRON_SECRET="test-cron"   # lets the tests run the background jobs at once
export SETTINGS_KEY="test-settings-key-for-tests-only-0123456789"   # locks secrets typed in Settings (Twilio token)
export TELEGRAM_BOT_TOKEN="test-bot" TELEGRAM_CHAT_ID="111,222" TELEGRAM_API_URL="http://127.0.0.1:4010"
# Google (alerts on the phones of drivers) is played by the same fake server.
export FCM_API_URL="http://127.0.0.1:4010"
# Emails go to a fake email server (tests/api/fake-email.ts).
export SMTP_TEST_ADDRESS="127.0.0.1:4011"
# A backup folder for the tests (tests/api/telegram-backup.test.ts writes its own files here). It starts with a good
# backup that was already told on Telegram, so the other tests get no "backup" messages.
export BACKUP_DIR="${TMPDIR:-/tmp}/cargoms-test-backups"
mkdir -p "$BACKUP_DIR"
# The folders of the page "Update and backup". The tests play the update helper and the backup box (tests/api/system.test.ts).
export CONTROL_DIR="${TMPDIR:-/tmp}/cargoms-test-control" WHOLE_BACKUP_DIR="${TMPDIR:-/tmp}/cargoms-test-whole-backup"
mkdir -p "$CONTROL_DIR/in" "$CONTROL_DIR/out" "$WHOLE_BACKUP_DIR/ask" "$WHOLE_BACKUP_DIR/out"
rm -f "$CONTROL_DIR/out/closed"
NOW=$(date -u +%Y-%m-%dT%H:%M:%SZ)
echo "{\"ok\":true,\"at\":\"$NOW\",\"lastGoodAt\":\"$NOW\",\"files\":\"\",\"locked\":false,\"copy\":\"off\",\"copyGoodAt\":\"\"}" > "$BACKUP_DIR/last-backup.json"
echo "INSERT INTO \"Setting\" (key, value, \"updatedAt\") VALUES ('_backupReport', '{\"at\":\"$NOW\",\"message\":true,\"file\":true,\"tries\":1}', now());" | npx prisma db execute --stdin --url "$DATABASE_URL" >/dev/null
exec npx next start -p "$PORT"
