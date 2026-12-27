# How the server is built

One computer on the internet (a cloud server with Ubuntu) runs everything, in **Docker** boxes. A Docker box (container) is a small closed computer inside the computer.

```mermaid
flowchart TB
  U[Browser or driver app] -->|https, 443| C[caddy]
  subgraph Server
    C --> A[app<br/>port 3000]
    C --> D[demo<br/>port 3000]
    A --> DB[(db<br/>PostgreSQL 16)]
    D --> DB
    A --> UP[(photos)]
    B[backup] --> DB
    B --> UP
    B --> F[(folder backups)]
  end
  B -->|second copy| X[USB disk or cloud]
  A -->|messages| T[Twilio]
  A -->|alerts| TG[Telegram]
```

| Box | What it does | From |
| --- | --- | --- |
| `caddy` | The door. Makes https by itself. Stops files over 8 MB | `docker/Caddyfile` |
| `app` | CargoMS: website, API and background jobs | `Dockerfile` |
| `demo` | The same program with made-up data | the same image as `app` |
| `db` | The database. Two databases inside: `cargoms` and `cargoms_demo` | `postgres:16` |
| `backup` | Copies the database and the photos every day | `docker/backup.Dockerfile` |

## The files

| File | What it is |
| --- | --- |
| `docker-compose.yml` | All boxes. Enough for a laptop |
| `docker-compose.server.yml` | Only for a real server: adds Caddy, closes the ports of the app |
| `docker-compose.staging.yml` | Only for the [full test copy](/server/staging) |
| `docker/start.sh` | What the app box does at each start |
| `docker/init-db.sql` | Makes the demo database, one time |
| `docker/db-ready.sh` | Is the database ready? It also sets a new password from `.env` |
| `docker/backup.sh`, `docker/restore.sh` | [Backup and restore](/server/backup) |
| `update.sh` | [Update the server](/server/update) |
| `start.bat`, `stop.bat`, `update.bat` | For a Windows laptop: double-click |

On a server you always use **two** files together:

```sh
docker compose -f docker-compose.yml -f docker-compose.server.yml up -d --build
```

::: warning Do not forget the second file
Without `docker-compose.server.yml` there is no Caddy and no https, and port 3000 is open to the world.
:::

## What happens at each start of the app

`docker/start.sh` does this, in this order:

1. Gives the folders for photos and keys to the small user `node`. Then the app goes on as `node`, not as root.
2. Makes a `SETTINGS_KEY` if `.env` has none, and keeps it in the volume `secrets`.
3. Runs new database changes (`prisma migrate deploy`).
4. Runs the base setup (`prisma/seed.ts`): ready roles, "Cash", the first super admin.
5. In the demo only: made-up data, if the database is empty.
6. Starts the app. If the settings are not safe, it does not start and says why (`src/lib/https.ts`).

## What must never be lost

Docker keeps these in **volumes** (folders that stay when a box is made new):

| Volume | What is in it |
| --- | --- |
| `dbdata` | Everything: shipments, money, workers |
| `uploads` | All photos |
| `secrets` | The key that opens the saved Twilio, Telegram and Firebase keys |
| `caddydata` | The https certificate. It can be made again |

::: danger Never type this on the server
`docker compose down -v`. The `-v` deletes all volumes. Without `-v` it is safe.
:::

## Without Docker

The app can also run on Vercel with a database from another company. It is more work, and there is no daily backup box. The steps are in `docs/GOING-LIVE.md`, "Option B".
