# Problems on the server

First two commands, always:

```sh
docker compose ps
docker compose logs --tail 100 app
```

::: tip One line for all commands
On the server, `docker compose up` needs both files: `docker compose -f docker-compose.yml -f docker-compose.server.yml up -d`. Commands like `ps`, `logs`, `restart` and `exec` work without them.
:::

## The website does not open

| `docker compose ps` says | Do this |
| --- | --- |
| No box is there | Start: `docker compose -f docker-compose.yml -f docker-compose.server.yml up -d` |
| `app` starts again and again | Read the app log. Mostly `.env`: no https, easy database password |
| `app` is "unhealthy" | The database: `docker compose restart db` |
| All is fine, but the browser says "not safe" | `docker logs` of the box caddy. Does the domain still point to this server? Are 80 and 443 open? |
| All is fine, and nothing comes | The firewall, or the server company |

## The app is slow

1. Watchdog > System health: which pages are slow, since when?
2. `docker stats --no-stream`: is the memory or the CPU full?
3. `df -h`: is the disk full?
4. Is a big report running? Excel files with many rows need time, but do not stop the others.
5. Since an update? Look for a list without a limit or a missing index: [Speed](/how/speed).

## The database does not answer

```sh
docker compose logs --tail 50 db
docker compose restart db
```

The app finds it again by itself. If the log says "No space left on device", the disk is full: [Is everything OK?](/server/monitoring).

## Messages are not sent

1. Page Messages: read the reason next to the message.
2. Twilio: is there money? Is the number still allowed?
3. Settings > Messages (Twilio): send a test message.
4. "The saved token cannot be opened"? `SETTINGS_KEY` changed. Type the token again.

What each reason means is in `docs/MESSAGES.md`.

## No backup

`docker compose logs --tail 50 backup`. Most often the disk is full, or the USB disk or the cloud key of the second copy is gone. How it works: [Backup and restore](/server/backup).

## Telegram is quiet

Watchdog > System health > send a test alert. Did somebody block the bot, or make a new token?

## The super admin lost the phone with the code app

First a backup code from the paper. None left? On the server:

```sh
docker compose exec app npm run reset-2fa -- +2519xxxxxxxx
```

At the next login the system shows a new QR code. **Be sure that you talk to the right person before you do this.**

## The super admin forgot the password

"Forgot password" on the login page sends a code by SMS. This needs Twilio. `SUPERADMIN_PASSWORD` in `.env` does **not** help: it counts only for an empty system.

Without Twilio, a developer must set it in the database. Make the scrambled password first, inside the app box, and then save it with `UPDATE "User"`. Write down who asked for it and when.

## Everything is broken

Go to "A new server after a disaster" on [Backup and restore](/server/backup). With a good second copy, you need about one hour.
