# Backup

Files: `docker/backup.sh`, `docker/restore.sh`, `src/lib/backup.ts`.

The backup runs in its own small box, next to the app. So it works also when the app has a problem.

## Once a day

```mermaid
flowchart TB
  A["Copy each database<br/>to a .part file"] --> B{"Can it be read?"}
  B -->|no| F["Failed. Old copies stay"]
  B -->|yes| C["Lock it with the password"]
  C --> D["Copy the photos"]
  D --> E["Remove copies older than 14 days"]
  E --> G["Send to the second place"]
  G --> H["Write last-backup.json"]
```

```code-of
docker/backup.sh from "backup_once() {" to "> \"$BACKUP_DIR/last-backup.json"
```

## What to notice

- **A half file never looks good.** It is `.part` until it is complete and checked.
- **The lock is tested.** `lock()` opens the locked file one time and compares it with the first one.
- **A bad day deletes nothing.** Old copies are removed only after a good new one. If backups stop working for a month, the last good ones are still there.

- **It looks at the clock, it does not sleep for a day.** A long `sleep` stops counting while a computer sleeps, so the backup came late.
- **One at a time.** The update button makes a backup too. `backup_alone` lets the second one wait.

```code-of
docker/backup.sh from "TRIES=0" to "sleep \"$LOOK_EVERY"
```

## How the app knows

The box writes `last-backup.json`. The app reads this file (`backupStatus`). No good copy for more than 30 hours means "old". When this stays for 30 minutes (`hasWaited`), the super admin gets one alert in the bell, and it goes to Telegram.

```json
{"ok":true,"lastGoodAt":"2026-12-27T00:00:03Z","locked":true,"copy":"ok"}
```

How to use it on the server, and how to put a backup back: [Backup and restore](/server/backup).
