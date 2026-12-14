# CargoMS: honest overview (14 Dec 2026)

This is a status report only. No code was changed for it.

## 1. What it is

| | |
|---|---|
| Who it is for | A cargo company that sends items between its own branches by plane (Ethiopia, Somalia, Kenya) |
| Users | Super admin, owner, branch managers, counter workers, drivers (and custom roles) |
| Type | A web system. It works on a computer and on a phone browser. There is no phone app yet, but the API is ready for one. |
| Main idea | The counter saves the item and prints a QR sticker. The manager puts items in a flight batch. Boxes are scanned at each step, and the receiver picks up with a code and ID. Customers get WhatsApp or SMS, and anyone can track the item online. |

## 2. Status

| Part | Status |
|---|---|
| Phase 1 Base setup | ✅ Done, merged |
| Phase 2 Shipments + money check | ✅ Done, merged |
| Phase 3 Flight batches | ✅ Done, merged |
| Phase 4 Pick up | ✅ Done, merged |
| Phase 5 Messages | ✅ Built, merged. Never tested with a real Twilio account. |
| Phase 6 Tracking & reports | ✅ Done, merged |
| Phase 7 Testing & going live | ✅ Code and guides done. Going live itself is not done (it needs your accounts). |
| Driver role + remove "Flying" | ⚠ Built and tested. PR 2 is waiting for you to merge it. |

📊 **Code built:** about 95% (100% after PR 2). **Ready for real use:** about 70%. The rest is real-world setup and testing: hosting, Twilio, real printers, scanners and phones.

**Not done:** going live on the internet, a real Twilio test, tests with real devices (label printer, USB scanner, phone camera), a phone app (not planned yet), and load tests with many users.

## 3. Features

| Group | Feature | Status |
|---|---|---|
| Login & people | Phone + password login, lock after 5 wrong tries, idle logout | ✅ done + tested |
| | 5 ready roles + custom roles with permissions | ✅ done + tested |
| | Workers, unlock, log out of all devices | ✅ done, tested by hand |
| | Password reset by SMS code | ⚠ built, needs Twilio, never tested for real |
| Places & setup | Countries, cities, branches (with map spot) | ✅ done |
| | Settings: name, logo, color, rules, message texts, calendar (Ethiopian/Gregorian) | ✅ done |
| | Feature Switches (super admin, with smart links between features) | ✅ done + tested |
| Shipments | Fast counter form, live price, boxes, weight, photos | ✅ done + tested |
| | Forbidden item and heavy weight warnings | ✅ done + tested |
| | Discounts with a reason, change, cancel | ✅ done + tested |
| | Receipt + QR stickers (label printer or A4) | ⚠ built, never printed on a real printer |
| Customers | Saved customers, auto fill by phone | ✅ done |
| Prices | Prices per route and category, copy a route | ✅ done |
| Payments | Payment types (cash, bank, mobile), photo proof | ✅ done + tested |
| | Daily money check per worker, locks the day, owner alert on difference | ✅ done + tested |
| Batches | Flight batch (one branch, one flight, one city), item list print | ✅ done + tested |
| Drivers | Driver role, My trips, airport scans, waybill + photo | ⚠ built + tested, waiting for PR 2 |
| Scanning | Phone camera or USB scanner, missing boxes list | ⚠ tested by typing codes only, not with a real camera or scanner |
| Pick up | ID check, other person with approval, pay at pick up | ✅ done + tested |
| Owner decisions | Refunds, returns, not picked up | ✅ done + tested |
| Messages | WhatsApp first, SMS backup, retries, cost per month | ⚠ built, never sent a real message |
| Tracking | Public tracking page (no names or phones), guessing protection | ✅ done + tested |
| | Public branch list with map | ⚠ the map pictures could not be checked here |
| Reports | Money, items, workers, not picked up, profit per route | ✅ done + tested |
| | Excel + PDF download | ✅ done + tested |
| | Smart report (busiest routes, slowest branches, best days) | ✅ done |
| Watchdog | Late items, strange activity, system health | ✅ done + tested |
| Admin | Activity Log (the database blocks changes) | ✅ done + tested |
| | Daily backups (keep 14 days) | ✅ done + tested in Docker |
| | Archive of items older than 2 years | ✅ built, nothing old to test with yet |
| Not built | Offline mode, phone app, accountant/hub roles | ❌ not built (decided not needed now) |

## 4. Tech

| | |
|---|---|
| Framework | Next.js 16 + TypeScript, React 19, Tailwind |
| Database | PostgreSQL 16 + Prisma |
| Messages | Twilio (WhatsApp + SMS), optional |
| Main packages | SWR, zod, bcryptjs, qrcode, @zxing (scan), leaflet (map), exceljs, pdfkit |
| Where it runs now | Your PC in Docker (real system on port 3000, demo on 3001) |
| Ready for | A cloud server with Docker + HTTPS (guide written), or Vercel (guide, untested) |
| GitHub | `main` = phases 1–7. Branch `claude/project-thread-xlfziv` = PR 2 (driver). |

## 5. Tests

| Kind | How many | Runs in CI? |
|---|---|---|
| Logic tests (vitest) | 20 tests in 2 files (scan codes, phones, dates, money, forbidden items, tracking guard, roles, Twilio signature, message text) | ✅ yes |
| Full day test (`npm run smoke`) | 23 checks (save, batch, driver scans, branch scan, pick up, tracking, reports, permissions) | ❌ no, run by hand (passed on dev, production build and Docker) |
| Screen (frontend) tests | 0 | ❌ |
| Browser tests | 0 automatic. Every page was opened by hand on computer and phone size. | ❌ |
| Type check + build | yes | ✅ yes |

**CI now:** green on `main` and green on PR 2.

## 6. Known bugs, weak spots, never tested

- **Never tested for real:** sending WhatsApp/SMS, SMS password reset, cloud photo storage (S3/R2), label printer, USB scanner, phone camera scan, map pictures, Vercel hosting.
- **No load test:** tested with about 1,000 demo items and a few users only.
- **One server only:** the tracking guard, the login cache and background jobs live in the server's memory. With 2+ servers they would not share.
- **Locking risk:** anyone who knows a phone number can lock that account with 5 wrong passwords. A manager must then unlock it.
- **Tracking sum question:** one answer can be used again for 10 minutes.
- **Packages:** `npm audit` shows 12 warnings (6 high) inside other packages (Prisma tools, Excel package). Not checked one by one.
- **Database password** in Docker is `postgres` (only this computer can reach it, but change it on a server).
- **Demo data** does not refresh by itself. After some weeks the charts look empty.
- **Night login alert** may be noisy if staff work at night.
- No outside security review.

## 7. Open PRs (merge order)

| Order | PR | What | CI |
|---|---|---|---|
| 1 | [PR 2](https://github.com/kulmiss/cargoms/pull/2) | Driver role, remove Flying step (+ this report) | ✅ green |

PR 1 (phases 1–7) is already merged.

## 8. Your open tasks

| Task | Why |
|---|---|
| Merge PR 2 | Gets the driver role |
| Pick hosting (cloud server suggested) + domain | To use it from all branches |
| Twilio account + WhatsApp templates | Messages to customers |
| Set strong `SUPERADMIN_PASSWORD`, `CRON_SECRET`, database password | Safety |
| Test a real label printer, scanner, phones | Never tested |
| Enter real data: branches, prices, workers, payment types | The real system starts empty |
| Copy backups to another place each week | A backup on the same computer is not enough |

## 9. Honest scores (out of 10)

| Area | Score | Why |
|---|---|---|
| Features | 8.5 | All planned features are built. Some are not tried on real devices. |
| Reliability | 6.5 | Works well in tests. Never used by real staff, no load test. |
| Security | 6.5 | Good basics: hashed passwords, permissions, locked log, no secrets in code. Weak spots are listed above, and there was no outside review. |
| Speed | 8 | Pages open in under 1 second and search takes about 20–30 ms with 1,000 items. Not tested big. |
| Design | 7.5 | Clean and phone friendly. Not tested with real users. |
| Tests | 4.5 | Few automatic tests. No screen or browser tests in CI. |
| Ready to go live | 5.5 | Code is ready. Hosting, Twilio and device tests are missing. |
| **Overall** | **6.5** | A strong first version. It needs a real-world trial before full use. |
