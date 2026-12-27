# First time on a server

The full guide with each step is `docs/GOING-LIVE.md`. This page is the short way, with the reasons.

## What the company needs

| What | Why |
| --- | --- |
| A cloud server with Ubuntu, 2 CPU, 4 GB memory | Enough for 50 to 200 workers |
| A domain, like `cargo.example.com` | https works only with a name |
| Twilio (you can add it later) | WhatsApp and SMS |
| A second place for backups | If the server breaks, the copy on it is gone too |

All accounts belong to the **company**, not to the developer.

## Steps

**1. Point the domain to the server.** An "A record" with the IP address of the server. One for the real system, one for the demo.

**2. Close the doors.** Only 22 (your login), 80 and 443 (the website) stay open:

```sh
sudo ufw allow 22 && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw enable
sudo apt install unattended-upgrades && sudo dpkg-reconfigure -plow unattended-upgrades
```

The second line installs safety updates of Ubuntu by itself. Log in with an SSH key, not with a password.

**3. Install Docker:** [docs.docker.com/engine/install/ubuntu](https://docs.docker.com/engine/install/ubuntu/).

**4. Get the code and fill in the settings:**

```sh
git clone https://github.com/kulmiss/cargoms.git
cd cargoms
cp .env.example .env
nano .env
```

What to fill in: [Settings in .env](/server/env).

**5. Start:**

```sh
docker compose -f docker-compose.yml -f docker-compose.server.yml up -d --build
```

The first time takes some minutes. Caddy gets the https certificate by itself. The domain must work before this, or Caddy cannot get it.

**6. Look if all is good:**

```sh
docker compose -f docker-compose.yml -f docker-compose.server.yml ps
curl https://cargo.example.com/api/health
```

**7. Log in as super admin.** Set up the authenticator app. **Write the 10 backup codes on paper.**

**8. Set up the second backup copy** and practice one restore: [Backup and restore](/server/backup).

**9. Set up the alerts:** [Is everything OK?](/server/monitoring).

**10. Go through the checklist** "Before you open it to all branches" in `docs/GOING-LIVE.md`: company name, countries, branches, prices, payment types, workers, a test sticker on the real printer, and one full test item.

## The app does not start?

It does this on purpose when something is not safe:

| It says | Do this |
| --- | --- |
| The address has no https | `APP_URL` and `DOMAIN` in `.env` |
| The database password is the easy one | Set a long `DB_PASSWORD` |
| The super admin was NOT made | `SUPERADMIN_PASSWORD` is the example or too short |

Read the text with `docker compose logs --tail 50 app`.
