# Going live (put CargoMS on the internet)

Right now CargoMS runs on each laptop. To let all branches use **one** system over the internet, you need a few accounts.
**These accounts are yours.** Claude did not make them. You make them, and you keep the passwords.

## What you need

| What | Why | Example companies |
|---|---|---|
| A server or hosting | The computer on the internet that runs CargoMS | A cloud server (VPS) like DigitalOcean, Hetzner, AWS Lightsail. Or Vercel (see Option B). |
| A domain | The web address, like `cargo.yourcompany.com` | Any domain seller (Namecheap, GoDaddy, Cloudflare...) |
| Twilio (optional) | WhatsApp and SMS messages | twilio.com. See [MESSAGES.md](MESSAGES.md). |
| Cloud file storage (only for Option B) | Keeps photos | Cloudflare R2 or Amazon S3 |

Pick a server location **close to Ethiopia** so the system is fast (for example Europe/Frankfurt or the Middle East if offered). Test the speed from a branch before you decide.

## Option A (simplest, we suggest this): one cloud server with Docker

It works the same way as on the laptops, so it is easy.
Background work (message retries, late alerts, Watchdog) runs by itself. Photos stay on the server.

1. Make a cloud server with **Ubuntu**, 2 CPU and 4 GB memory is enough to start (50 to 200 workers).
2. In your domain settings, add an **A record**: `cargo` -> the server IP address. Do the same for `demo` if you want the demo website online.
3. Log in to the server and install Docker: https://docs.docker.com/engine/install/ubuntu/
4. Get the code and fill the settings:
   ```
   git clone https://github.com/kulmiss/cargoms.git
   cd cargoms
   cp .env.example .env
   nano .env
   ```
   Fill in: `SUPERADMIN_PHONE`, `SUPERADMIN_PASSWORD`, `DOMAIN`, `DEMO_DOMAIN`, `CRON_SECRET` (any long random text), `SETTINGS_KEY` (any long random text, 32 letters or more; never change it), and Twilio if you have it (or type the Twilio keys later in Settings > Messages (Twilio)).
5. Start:
   ```
   docker compose -f docker-compose.yml -f docker-compose.server.yml up -d --build
   ```
6. Open `https://your-domain`. HTTPS (the lock) is made by itself in about 1 minute.

**Update later:** `git pull` then the same `docker compose ... up -d --build` command.

**Backups:** a copy of the databases AND the photos is made every day in the `backups` folder on the server. Copies are kept 14 days. Also copy that folder to another place (for example your own laptop or cloud storage) every week. A backup on the same server is not enough if the server breaks.

- If a backup does not work, the owner sees a red alert in the system ("The daily backup is not working"). `https://your-domain/api/health` also shows `"backup": "ok"`, `"failed"` or `"old"`.
- A broken day never deletes good copies. Old copies are removed only after a new good copy is made.

**Put a backup back (restore):**
1. Look at the file names: `ls backups`
2. Stop the app: `docker compose stop app demo`
3. Put the copy back (use your file names):
   `docker compose run --rm -e PGPASSWORD=postgres backup sh /restore.sh cargoms_2026-12-16_0300.dump photos-uploads_2026-12-16_0300.tar.gz`
4. Start the app: `docker compose start app demo`
5. Log in and check the newest items.

Practice this once before you go live (for example on the demo database: `cargoms_demo_....dump`), so you know it works.

**Database password:** the database is only reachable inside the server. If you want, change `postgres` to a strong password in `docker-compose.yml` (in 3 places) before the first start.

## Option B: Vercel + managed database

Possible, but more setup. Vercel does not keep files and does not run things all the time, so:

1. Make a managed **PostgreSQL** database (Neon, Supabase, AWS RDS...). Copy its address into `DATABASE_URL`.
2. Make **cloud file storage** (Cloudflare R2 or Amazon S3). Set `STORAGE="s3"` and the `S3_...` values.
3. Import the GitHub project in Vercel. Add all `.env` values in Vercel "Environment Variables". Set `APP_URL` to your domain with `https://`, and set `TRUST_PROXY="true"` (Vercel sits in front of the app, like Caddy).
4. Build command: `npx prisma migrate deploy && npx tsx prisma/seed.ts && npm run build`.
5. Background work: make a **cron job** that calls `https://your-domain/api/v1/cron` every 5 minutes with the header `Authorization: Bearer <CRON_SECRET>`. (Vercel Cron can do this on paid plans. A free outside cron service also works.)
6. The demo website needs a **second** Vercel project with its own database and `DEMO_MODE="true"`.

## HTTPS is required

On a real web address, the system only works with **https** (the lock in the browser).
- If `APP_URL` is a real web address with `http://`, the system **will not start**. It prints why.
- If someone opens the `http://` address, they are sent to `https://`. Saving over plain `http://` is refused.
- Phones and computers are told to always use https (this is called HSTS).
- On your own laptop or office network (`localhost`, `192.168...`, `10....`) http still works.

## Two-step login (owner, super admin, and every role that sees all branches)

The owner, the super admin and every worker whose role **sees all branches** log in with **password + a 6-digit code** from an authenticator app on their phone (Google Authenticator, Microsoft Authenticator, Authy...). Other workers use only the password.
- **First login:** the system shows a picture (QR code). Scan it with the app, type the code, and **save the 10 backup codes** on paper.
- **Lost phone (owner):** the super admin opens Workers, the owner, then **Reset authenticator app**. The owner sets it up again at the next login.
- **Lost phone (super admin):** use a backup code. If none are left, run on the server: `docker compose exec app npm run reset-2fa -- +2519xxxxxxxx`
- 5 wrong codes lock the account for 1 hour, the same as wrong passwords. The super admin can change both numbers in Settings > Login safety.
- The demo website does not ask for the code.

## Before you open it to all branches (checklist)

- [ ] Log in as super admin. Set up the authenticator app and save the backup codes. Change the password.
- [ ] Settings: company name, logo, color, rules, message texts.
- [ ] Countries, cities, branches (with map location).
- [ ] Categories and prices for every route.
- [ ] Payment types (cash, bank, mobile money).
- [ ] Roles and workers. Give each worker their own account.
- [ ] Feature Switches: turn OFF what you do not use yet.
- [ ] Twilio: send a test message from the Messages page.
- [ ] Print a test receipt and stickers on the real printer.
- [ ] Scan a test sticker with the real scanner or phone.
- [ ] Do one full test item from saving to pick up. Then cancel it.
- [ ] Phone alerts: set up Telegram and the outside checker, then press **Send a test alert** on the Watchdog page. See [ALERTS.md](ALERTS.md).
- [ ] Check that the daily backup files (database and photos) appear in `backups`, and that `last-backup.json` says `"ok":true`.
- [ ] Practice one restore (see "Put a backup back").

## Full test on a safe copy first (staging)

Before you go live, and before each big update, test everything on a **copy** of the server setup.
The copy has its own name and its own data. It never touches your real data.
On a Linux computer or server with Docker (or Windows with WSL), in the cargoms folder:

```
bash scripts/staging/run.sh        # about 10 minutes: builds, starts the copy, runs every test
bash scripts/staging/load.sh       # optional, about 6 minutes: 50, 100 and 200 workers at once
```

It prints OK or FAIL for each check and saves the result in `staging-backups/results.txt`.
The copy keeps running, so you can try it: open https://cargoms.localhost (all passwords: demo1234).
Messages and Telegram alerts go to a fake server, so nobody gets a real SMS.
GitHub also runs this full test by itself for every change ("Full test" in the Actions tab).

## Test that everything works

On the **demo** website only (never on the real one):

```
npm run smoke -- https://demo.your-domain
```

It saves a test item, makes a flight batch, scans, picks up and checks the reports. It prints "All good." at the end.
