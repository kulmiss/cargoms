# Full test copy (staging)

Staging is a full copy of the real server setup on your computer: the same boxes, https, database password, backup. But with made-up data, and with a pretend Twilio and Telegram. **It never touches real data.**

```sh
bash scripts/staging/run.sh
```

It takes about 10 minutes. You need Docker, on Linux, Mac, or Windows with WSL.

## What it checks

1. **The server:** https works, http goes to https, the app is not root, files over 8 MB are stopped, the database is closed to the internet, the easy password is refused.
2. **Backup:** it is made, locked, copied to a second place, and **put back**. A wrong password changes nothing.
3. **Restart:** the data stays. When the database stops, the app says so. When it is back, the app works again by itself.
4. **All API tests and all browser tests**, through https.
5. **The demo website:** a full normal day.

Each line says OK or FAIL. The results are in the folder `staging-backups`, in the file `results.txt`.

## Options

| | |
| --- | --- |
| `STOP=1 bash scripts/staging/run.sh` | Stop the copy and delete its data at the end |
| `SKIP_BUILD=1` | Use the image that is built already |
| `SKIP_SUITES=1` | Only the server checks, about 3 minutes |

After the run, the copy stays on. Open `https://cargoms.localhost` (password `demo1234`). The browser says the certificate is not known. This is right for a test copy.

## Many workers at once

```sh
bash scripts/staging/load.sh
```

It plays 50, 100 and 200 workers at the same time and shows how fast the answers are. About 6 minutes. Do this after a change that touches many pages.

## Big data

`scripts/perf` holds scripts for a big test database, to find slow lists.

## When

- GitHub runs the full test for every pull request (`.github/workflows/full-test.yml`).
- Run it yourself before a change of Docker, Caddy, the backup, or a big library.

The files: `docker-compose.staging.yml`, `docker/Caddyfile.staging`, `scripts/staging/run.sh`, `scripts/staging/load.sh`.
