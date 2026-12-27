# Speed

Speed is the first rule of the owner. A customer stands at the counter. But: **speed never removes a feature.**

## What makes it fast

| Trick | Where |
| --- | --- |
| Settings are kept 5 seconds, switches 3 seconds, logins 4 seconds | `src/lib/settings.ts`, `src/lib/features.ts`, `src/lib/auth.ts` |
| The first page tells the browser which data it will need, so it loads both at once | `askEarly` in `src/components/load-problem.tsx` |
| The menu loads the next page before the click | links in `src/components/shell.tsx` |
| One call brings everything a form needs | `/shipments/form-data` |
| Long lists come page by page | `src/lib/paging.ts` |
| Indexes for every search | files named `speed_indexes` in `prisma/migrations` |
| Photos are made smaller in the browser | `shrinkImage` in `src/lib/client.ts` |
| Passwords are checked next to the app, not in its way | `@node-rs/bcrypt` |
| Big Excel and PDF files rest between rows | `breathe` in `src/lib/lines.ts` |
| Messages go out after the answer | `queueMessage` in `src/modules/messages/service.ts` |

## The caches

The caches are on `globalThis`. This looks strange, but there is a reason. Next.js loads pages and API parts as separate copies of the code. Without `globalThis`, each copy would have its own cache. Then a worker who was turned off could still open pages for some seconds.

When you change data that is in a cache, **clear it**: `forgetSessions()`, `clearFeatureCache()`. `saveSetting()` clears its cache by itself.

::: warning Only one copy of the app
These caches, the login limits and the tick of the jobs live in the memory of one app. If you ever run two copies, jobs run twice and changes show some seconds later on the other copy. Then you need a shared place, like Redis or the database.
:::

## Rules for new code

1. **No query in a loop.** Get all rows with one `findMany` and `in: ids`. For counts see `src/modules/shipments/counts.ts`.
2. **Independent queries together** with `Promise.all`.
3. **Only the fields you need** with `select`.
4. **A new filter on a big table needs an index.** Big tables: `Shipment`, `Box`, `Scan`, `ActivityLog`, `MessageLog`.
5. **A link in each row of a list** gets `prefetch={false}`.
6. **Test with much data.** With 50 rows everything is fast.

## Measure it

| File | What it does |
| --- | --- |
| `scripts/perf/grow-data.sql` | Fills a **test** database with very many items |
| `scripts/perf/grow-activity.sql` | The same for the Activity Log |
| `scripts/perf/measure-api.ts` | How long each API address takes |
| `scripts/perf/measure.mjs` | How long the pages take in a browser |
| `scripts/perf/load-test.ts` | Many workers at the same time |

The live system measures itself too. `route()` tells `src/lib/health.ts` how long each request took. The Watchdog page shows slow pages.
