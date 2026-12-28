# Folders

```
cargoms/
├── src/
│   ├── app/
│   │   ├── (app)/         Staff pages. One folder = one page
│   │   ├── (auth)/        Login and "forgot password"
│   │   ├── (public)/      Customer website
│   │   ├── print/         Receipt, stickers, batch list
│   │   └── api/v1/        The API. Each folder has a route.ts
│   ├── modules/           The work of each feature
│   ├── lib/               Helpers that everybody uses
│   ├── components/        Screen parts that everybody uses
│   ├── proxy.ts           Runs before each request
│   └── instrumentation.ts Runs one time at the start
├── prisma/                Tables, changes to tables, first data, demo data
├── tests/                 Unit tests, API tests, browser tests
├── scripts/               Test server, checks, speed tests, staging
├── docker/                Files for the server
├── docs/                  Guides for the owner, and DECISIONS.md
├── developer-docs/        These docs
└── mobile/driver/         The driver app (Flutter)
```

A name in brackets, like `(app)`, is **not** part of the web address. `src/app/(app)/scan/page.tsx` is the page `/scan`. The brackets only let a group of pages share one layout.

## Where do I find...?

| I look for | Go to |
| --- | --- |
| The page `/money-check` | `src/app/(app)/money-check` |
| The answer of `/api/v1/scan` | `src/app/api/v1/scan/route.ts` |
| The rules of scanning | `src/modules/scan/service.ts` |
| A text on a button | Search the text in `src`. Texts are in the code of the screen |
| A table | `prisma/schema.prisma` |
| The menu | `src/components/nav.ts` |
| A color or a style | `src/app/globals.css` |
| The list of rights | `src/lib/permissions.ts` |
| The list of features | `src/modules/registry.ts` |
| Why something is as it is | `docs/DECISIONS.md` |

Every file with one line about it is in the lists: [pages](/reference/made/files-pages), [API](/reference/made/files-api), [helpers](/reference/made/files-lib), [modules](/reference/made/files-modules), [tests](/reference/made/files-tests), [the rest](/reference/made/files-other).

## What goes where

| You write | Put it in |
| --- | --- |
| A rule of one feature | `src/modules/<feature>/service.ts` |
| A part of a screen for one feature | `src/modules/<feature>/`, or next to the page |
| A helper that many features need | `src/lib/` |
| A button, a window, a table for everybody | `src/components/` |
| A new page | `src/app/(app)/<name>/page.tsx` |

Two rules keep it clean:

1. **No file is longer than 900 lines.** Split it before.
2. **`src/lib` never needs a screen.** Files in `src/lib` that start with `use-` are for screens (React hooks). The others also work on the server.

## The modules

| Folder | What it does | Read more |
| --- | --- | --- |
| `src/modules/auth` | Find a worker, second login step | [Login](/features/login) |
| `src/modules/batches` | Flight batches | [Batches](/features/batches) |
| `src/modules/countries` | Add and change a country | [Places](/features/places) |
| `src/modules/customers` | Customers of one branch, fast | [Customers](/features/customers) |
| `src/modules/damage` | Damage reports | [Damage](/features/damage) |
| `src/modules/dashboard` | Home page | [Home](/features/home) |
| `src/modules/drivers` | Pick a driver, tell a driver | [Drivers](/features/drivers) |
| `src/modules/email` | Reports and alerts by email | [Emails](/features/email) |
| `src/modules/help` | Texts of the Help page | [Help](/features/help) |
| `src/modules/incoming` | Sound for new items | [Coming to my branch](/features/incoming) |
| `src/modules/lost` | Lost boxes | [Lost boxes](/features/lost-boxes) |
| `src/modules/loyalty` | Loyalty rewards | [Loyalty](/features/loyalty) |
| `src/modules/messages` | SMS and WhatsApp | [Messages](/features/messages) |
| `src/modules/money-check` | Daily money check | [Money check](/features/money-check) |
| `src/modules/money-out` | Costs and cash to the bank | [Money out](/features/money-out) |
| `src/modules/outside-alerts` | Telegram, daily summary, backup report | [Telegram](/features/telegram) |
| `src/modules/payments` | Take and give back money | [Payments](/features/payments) |
| `src/modules/prices` | Prices of a route | [Prices](/features/prices) |
| `src/modules/push` | Alerts on the phone of a driver | [Alerts on the phone](/driver-app/push) |
| `src/modules/reports` | Reports, Excel, PDF | [Reports](/features/reports) |
| `src/modules/returns` | Refund questions, trips back | [Refunds and returns](/features/refunds-and-returns) |
| `src/modules/scan` | Scan a box | [Scan](/features/scan) |
| `src/modules/settings` | Parts of the Settings page | [Settings](/features/settings) |
| `src/modules/shipments` | Shipments | [New shipment](/features/new-shipment) |
| `src/modules/supplies` | Bags, tape, pens | [Supplies](/features/supplies) |
| `src/modules/tracking` | Public tracking | [Customer website](/features/public-website) |
| `src/modules/watchdog` | Look for problems | [Watchdog](/features/watchdog) |
| `src/modules/workers` | Who may change which worker | [Workers](/features/workers) |

Five files stand alone in that folder: `src/modules/registry.ts` (all features), `src/modules/jobs.ts` and `src/modules/jobs-extra.ts` ([background jobs](/how/jobs)), `src/modules/pickup-jobs.ts` ([not picked up](/features/not-picked-up)) and `src/modules/reminders.ts` ([pick up reminder](/features/not-picked-up)).
