# How the code is built

A short guide for a new developer. The long one is a website: run `npm run docs` (see [developer-docs](../developer-docs/README.md)).
Read [DECISIONS.md](DECISIONS.md) too: it has every rule the owner decided.

## Tools

| Tool | What it is for |
| --- | --- |
| Node 22 | Runs the app. The server, Docker and GitHub all use 22. `.nvmrc` says so. |
| Next.js 16 | The web app: screens and the API in one project. |
| TypeScript 7 | JavaScript with types. `npm run lint` checks the types. |
| Tailwind 4 | The look (CSS classes in the screens). |
| PostgreSQL + Prisma 6 | The database. `prisma/schema.prisma` lists all tables. |
| Twilio | WhatsApp and SMS messages. |
| Vitest | Unit and API tests. |
| Playwright | Browser tests (Chrome, Firefox and Safari's engine). |
| Prettier | Lays out all code the same way. |

Next.js 16 is newer than many guides on the internet. When in doubt, read the guides in `node_modules/next/dist/docs/`.

## Folders

```
src/
  app/
    (app)/        Staff screens (each folder is one page, for example shipments/page.tsx)
    (auth)/       Login and "forgot password"
    (public)/     Pages for customers (home, tracking, branches, help). Their look is in site.css, their drawings in drawings.tsx
    print/        Receipts, stickers and batch lists for the printer
    api/v1/       The API. Each folder has a route.ts (GET, POST, PATCH...)
  modules/        The work of each feature (shipments, batches, money-check, loyalty...)
                  service.ts = rules and database work, *.tsx = parts of screens
  lib/            Shared helpers (login, permissions, money, dates, the API wrapper...)
  components/     Shared screen parts (buttons, tables, the menu)
prisma/           Database tables, changes to the tables (migrations) and demo data
tests/            Tests (see tests/README.md)
scripts/          Test server, speed tests, staging copy
docker/           Files for the Docker setup on the server
docs/             Guides (setup, going live, messages, alerts, decisions)
```

## How a screen gets its data

1. The screen asks the API, for example `GET /api/v1/alerts`.
2. `src/app/api/v1/alerts/route.ts` answers. Every route uses `route()` from `src/lib/api.ts`.
   `route()` checks the login, the permission (`perm`) and the feature switch (`feature`),
   and turns errors into clear messages.
3. The screen uses `useSWR` (it loads data and keeps it fresh) or `api()` from `src/lib/client.ts`.

The screen takes the **type of the answer from the route file**, so both always match:

```tsx
import type { ApiData } from "@/lib/api-types";
import type { GET as AlertsGet } from "@/app/api/v1/alerts/route";

const { data } = useSWR<ApiData<typeof AlertsGet>>("/alerts", fetcher);
```

If you change what a route sends, `npm run lint` shows every screen that must change too.
`import type` is only for the type check. No server code goes to the browser.

## Rules for code

- **No `any`.** `any` turns off the type check. Use a real type, often `ApiData<typeof GET>`.
  `npm run check:any` finds new ones. If there is truly no other way, put `// any-ok: <reason>` on the line before.
- **Failed actions:** `catch (e) { toast.error(errorText(e)); }` (`errorText` is in `src/lib/client.ts`).
- **Layout:** run `npm run format` before you save your work. GitHub checks it.
- **Easy English** in everything people see: buttons, labels, messages, help. Explain any hard word.
- **Never say "owner" on worker screens**, and use the company name from Settings, never a fixed name.
- **Every feature can be turned off** (see `src/modules/registry.ts`). Check `feature` in the route
  and `on("...")` in the screen.
- **Permissions:** the list is in `src/lib/permissions.ts`. Check `perm` in the route and `can("...")` in the screen.
  The server always checks again: hiding a button is not enough.

## Commands

```
npm run dev            Start the app on your computer (http://localhost:3000)
npm run lint           Type check
npm run format         Lay out all code (Prettier)
npm run check:any      Find "any" types
npm run check:routes   Every API address says who may use it
npm test               Unit tests (fast, no database)
npm run test:api       API tests (needs the test app: see tests/README.md)
npm run test:e2e       Browser tests (needs the test app)
npm run build          Build the app, like the server does
```

## Before you open a pull request

`npm run lint`, `npm run format:check`, `npm run check:any`, `npm run check:routes` and `npm test` should all pass.
GitHub then runs all of them again, plus the API tests and the browser tests on a real test copy of the app.
