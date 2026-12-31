# Settings in .env

The file `.env` in the main folder holds the settings and secrets of **one** computer. Git never takes it. `.env.example` shows all lines, with a comment for each.

::: danger Treat .env like a key to the house
It opens the database, the backups and Twilio. Never send it in a chat. Never put it in a picture. Keep a copy in a safe place: without `SETTINGS_KEY` and `BACKUP_PASSWORD` a restore on a new server is not complete.
:::

## Must have on a real server

| Setting | What to write |
| --- | --- |
| `DOMAIN` | The address without https, like `cargo.example.com`. The server file makes `APP_URL` and `TRUST_PROXY` from it |
| `DB_PASSWORD` | 20 or more letters and numbers. Only letters, numbers, `-` and `_` |
| `SUPERADMIN_PHONE`, `SUPERADMIN_PASSWORD` | The first super admin. Used **one time**, when there is no super admin yet |
| `SETTINGS_KEY` | Long random text. Locks the keys typed in Settings. **Never change it** |
| `BACKUP_PASSWORD` | Locks the backup files. Write it on paper |
| `CRON_SECRET` | Long random text |

A good random text:

```sh
openssl rand -hex 32
```

## Good to have

| Setting | What it does |
| --- | --- |
| `BACKUP_COPY_DIR` or the `BACKUP_S3_...` lines | The second backup copy |
| `HEARTBEAT_URL` | The outside checker. It tells you when the **whole server** is off |
| `DEMO_DOMAIN` | The address of the demo website |
| `WWW_DOMAIN` | The address with `www.` in front. It sends people to `DOMAIN` |
| `STORAGE` and the `S3_...` lines | Photos in the cloud, not on the server |

## Settings page or .env?

Twilio, Telegram, Firebase and email keys can be typed on the Settings page by the super admin. This is better: no restart, and they are locked in the database. The lines in `.env` count only when the Settings page has nothing.

## After a change

Run the start command again. Docker sees what changed:

```sh
docker compose -f docker-compose.yml -f docker-compose.server.yml up -d
```

Only `docker compose restart` is **not** enough. It does not read `.env` again.

## What if ...

| | |
| --- | --- |
| `SETTINGS_KEY` is lost or changed | The app runs. But the saved Twilio, Telegram, Firebase and email keys cannot be opened. Type them again |
| `DB_PASSWORD` is lost | Write a new one and run the start command. Your data stays |
| `BACKUP_PASSWORD` is lost | Old backups cannot be opened by anybody. Set a new one now, for the next backups |

All settings, with the comments: [the list](/reference/made/env).
