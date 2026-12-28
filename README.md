# CargoMS

CargoMS is a system for a cargo company.
It moves items from one branch to another branch by Ethiopian Airlines cargo.

- Staff save items at the counter and print a receipt and QR stickers.
- The branch manager puts items into a flight batch.
- Items are scanned at the airport and at the pickup branch.
- The receiver picks up the item with the code and an ID.
- Sender and receiver get WhatsApp messages (SMS if WhatsApp fails).
- Anyone can check an item on the public tracking page.
- The owner sees reports, alerts, the Watchdog and the full Activity Log.

## Start it on a Windows laptop

See **[docs/SETUP-WINDOWS.md](docs/SETUP-WINDOWS.md)**. In short: install Docker Desktop, then double-click `start.bat`.

- Real system: http://localhost:3000 (starts empty)
- Demo website: http://localhost:3001 (dummy data, password `demo1234`)

## Put it on the internet

See **[docs/GOING-LIVE.md](docs/GOING-LIVE.md)** (server, domain, HTTPS, backups, checklist).
WhatsApp and SMS: **[docs/MESSAGES.md](docs/MESSAGES.md)**.
Phone alerts (Telegram) when something stops working: **[docs/ALERTS.md](docs/ALERTS.md)**.
Reports and alerts by email: **[docs/EMAIL.md](docs/EMAIL.md)**.

## For developers

Tools: Next.js + TypeScript, Tailwind, PostgreSQL + Prisma, Twilio.

Use **Node 22** (the same as the server and the GitHub tests). The file `.nvmrc` says so, and `nvm use` picks it.

New here? Run `npm run docs`. It opens the **developer docs** at http://localhost:4000: a website with every feature, the key code step by step, recipes, and drawings (the pages are in [developer-docs/](developer-docs/)).

For a short version, read **[docs/HOW-THE-CODE-IS-BUILT.md](docs/HOW-THE-CODE-IS-BUILT.md)** first: folders, how a screen gets its data, and the rules for code.

```
npm install
cp .env.example .env          # then fill in your values
npx prisma migrate deploy     # make the tables
npx tsx prisma/seed.ts        # roles + first super admin
npm run dev                   # http://localhost:3000
```

Demo data on a separate database: set `DEMO_MODE=true` and a demo `DATABASE_URL`, then `npm run demo:reset`.

Checks:

```
npm run lint                               # type check
npm test                                   # small automatic tests
npm run smoke -- http://localhost:3001     # full day test on the DEMO site (save, batch, scan, pick up, reports)
```

### How the code is organized

| Folder | What is inside |
|---|---|
| `prisma/` | Database tables (`schema.prisma`), changes (`migrations/`), base setup and demo data |
| `src/app/(app)/` | Screens for logged-in workers |
| `src/app/(auth)/` | Login and password reset screens |
| `src/app/api/v1/` | The API (used by the screens and by future mobile apps) |
| `src/modules/` | Each feature in its own folder. `registry.ts` lists all features (Feature Switches) |
| `src/lib/` | Shared helpers: login, permissions, Activity Log, settings, money, dates, phones |
| `src/components/` | Shared look: buttons, tables, side panels, menu |
| `docker/` | Start script, daily backup script |
| `docs/` | Decisions and guides |
| `developer-docs/` | The website that explains everything to a new developer |

### API for mobile apps

All screens use the same API at `/api/v1/...`.
Log in with `POST /api/v1/auth/login` (`phone`, `password`). It returns a `token`.
Send it with each call: `Authorization: Bearer <token>`.
See [docs/API.md](docs/API.md).

### Rules


- Never put passwords or secret keys in this repository. Use `.env` (it is not uploaded).
- All words in the system use very easy English.
- The Activity Log cannot be changed or deleted (the database blocks it).

All decisions: [docs/DECISIONS.md](docs/DECISIONS.md).


Update test 1
