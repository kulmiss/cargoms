# Is everything OK?

## Four ways to know

| | Who tells you | Works when the server is off? |
| --- | --- | --- |
| **Telegram alerts** | The app checks itself every 2 minutes | No |
| **Outside checker** | A website that waits for "I am alive" | **Yes** |
| **Watchdog > System health** | You look | No |
| **`/api/health`** | You or a program looks | Then it does not answer |

Set up the first two on the first day. All steps are in `docs/ALERTS.md`.

```mermaid
flowchart LR
  A[app] -->|every 2 minutes: I am alive| H[Outside checker]
  A -->|a problem| T[Telegram]
  H -->|no call for some minutes| T
  T --> P[Your phone]
```

## What the alerts mean

| Alert | First thing to do |
| --- | --- |
| The database is not answering | `docker compose restart db` |
| SMS and WhatsApp are not working | Look at the Twilio account: money, turned on? |
| The daily backup is not working | `docker compose logs --tail 50 backup` |
| The second backup copy is not working | The `BACKUP_` lines in `.env`. Is the USB disk there? |
| The server disk is almost full | See below |
| Many errors in the system | `docker compose logs --tail 200 app` |
| CargoMS is DOWN (from the outside checker) | Is the server on? Log in with SSH |

A problem that stays is told again every 6 hours. When it is over, you get "fixed now".

## The health address

`https://your-domain/api/health` needs no login and shows nothing private.

```code-of
src/app/api/health/route.ts from "const t0" to "status: 503"
```

| `backup` | |
| --- | --- |
| `ok` | A good copy in the last 30 hours |
| `failed` | The last try did not work |
| `old` | No good copy for 30 hours |
| `unknown` | No backup folder, like on your laptop |

`backupCopy` is the second copy. `off` = not set up.

## Useful commands

```sh
docker compose ps                       # are all boxes "healthy"?
docker compose logs --tail 100 app      # the last lines of the app
docker compose logs -f app              # follow it live (stop with Ctrl + C)
docker stats --no-stream                # memory and CPU of each box
df -h                                   # room on the disk
docker compose exec db psql -U postgres cargoms   # look into the database
```

::: warning In the real database: look, do not touch
Use only `SELECT`. A change by hand is not in the Activity Log, and it can break a rule that the app needs.
:::

## The disk is full

1. `df -h` shows how full it is.
2. `docker image prune` deletes old images from old updates. This is safe.
3. Look how big the folder `backups` is. Many photos? Then 14 copies need a lot of room.
4. Photos can move to cloud storage (`STORAGE="s3"`), or take a bigger disk.

Do not delete files inside Docker volumes by hand. Logs are never the reason: each box keeps 50 MB at most.
