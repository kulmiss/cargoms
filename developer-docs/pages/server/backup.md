# Backup and restore

The box `backup` makes a copy every day. How the script works, step by step: [The daily backup](/code/backup).

| | |
| --- | --- |
| What | Both databases (real and demo) and all photos |
| When | When the last good one is 24 hours old. It looks every minute, so also soon after a computer wakes up |
| It failed | It tries again after 10 minutes, then every 6 hours |
| Where | The folder `backups` on the server |
| How long | 14 days. The second copy: 30 days |
| Locked | Yes, when `BACKUP_PASSWORD` is set. File names end with `.gpg` |

## Three places

1. **On the server** (`backups`). Good when somebody deleted something by mistake.
2. **The second copy.** Good when the server is broken. Set `BACKUP_COPY_DIR` (a USB disk or a folder) or the `BACKUP_S3_...` lines (cloud).
3. **Telegram.** The locked database file goes to one person, if it is smaller than 50 MB. Without the photos.

::: danger Number 1 alone is not enough
If the server breaks or somebody breaks into it, the backups on it are gone too. Set up number 2 on the first day.
:::

## Make a backup now

```sh
docker compose exec backup env ONCE=1 sh /backup.sh
cat backups/last-backup.json
```

`"ok":true` is good.

## One file with everything

The super admin can press **Make a backup file** on the page "Update and backup": one locked zip file with the database, photos, code, keys and Excel lists. `restore-everything.sh` puts it back on an empty server. See `docs/UPDATE-AND-BACKUP.md`.

## Put a backup back

::: danger This replaces the whole database
Everything after the time of the backup is lost. First make a backup of **now**, also when it is broken.
:::

```sh
ls backups
docker compose stop app demo
docker compose run --rm --entrypoint sh backup /restore.sh \
  cargoms_2026-12-16_0300.dump.gpg photos-uploads_2026-12-16_0300.tar.gz.gpg
docker compose start app demo
```

- Use the full name, with `.gpg`. The `BACKUP_PASSWORD` in `.env` must be the one the file was locked with.
- The name says which database is replaced: `cargoms_...` or `cargoms_demo_...`.
- The script opens and checks the file **before** it deletes anything.
- The photos are optional. The second file name is for them.

Then log in and look at the newest items.

## A new server after a disaster

1. Do the steps on [First time on a server](/server/first-time). Use the **same** `SETTINGS_KEY` and `BACKUP_PASSWORD`.
2. Put the files of the second copy in the folder `backups`.
3. Put them back, like above.
4. Point the domain to the new server.

If `.env` had no `SETTINGS_KEY`, the key was only on the old server. Then type the Twilio, Telegram and Firebase keys again.

## Practice

**A backup that nobody ever put back is only a hope.** Practice it every three months, with the demo database:

```sh
docker compose stop demo
docker compose run --rm --entrypoint sh backup /restore.sh cargoms_demo_2026-12-16_0300.dump.gpg
docker compose start demo
```

## Did it work today?

Four places tell you: the bell, Telegram, Watchdog > System health, and `/api/health` (`backup` and `backupCopy`). More: [Is everything OK?](/server/monitoring).
