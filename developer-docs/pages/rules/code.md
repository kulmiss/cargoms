# Rules for code

The computer checks some of these. The others are up to you.

## The computer checks

| Rule | Check | Fix |
| --- | --- | --- |
| The types fit | `npm run lint` | |
| No variable that nobody uses | `npm run lint` | Delete it |
| Same layout everywhere (Prettier, 120 letters in a line) | `npm run format:check` | `npm run format` |
| No `any` | `npm run check:any` | A real type, often `ApiData<typeof GET>` |
| Every API address says who may use it | `npm run check:routes` | [Add an API address](/how-to/add-an-api-address) |
| No keys in the code | `gitleaks` on GitHub | Use `.env` |

If there is truly no other way than `any`, write the reason on the line before: `// any-ok: <reason>`.

## You check

**Where code goes**

- The route is small. The rules are in `service.ts` of the module. The screen only shows.
- One feature, one folder in `src/modules`.
- Two features need the same thing? Put it in `src/lib` (no screen) or `src/components` (screen).
- No file longer than 900 lines. Split it by what it does.

**Money**

- Never `+` two prices without `round2()`. `0.1 + 0.2` is not `0.3` in a computer.
- From the database, money is a `Decimal`. Make it a number with `toNum()`.
- Never add two money types.
- Work out the total with the shared functions, on the screen and on the server.

**Time**

- A day belongs to a **branch**. `dayKey(new Date(), timeZone)`. Never `new Date().toISOString().slice(0, 10)`.
- In the database, a time is UTC. A day is a text like `2026-12-24`.

**Saving**

- Change money, status or a count: inside a transaction, with the row locked, and checked again **after** the lock.
- Lock in this order: first the batch, then the items by id, then the questions about an item. In another order two workers wait for each other for ever.
- Send messages and write the log **after** the transaction.
- Never save all of `prefs` of a worker. Use `savePrefs`.

**Speed**

- Limit every list. Ask only for the fields you need.
- No question to the database inside a loop. Ask once for all.
- A link in a row of a list has `prefetch={false}`.
- Long work: `breathe()` and `inLines()` from `src/lib/lines.ts`.

**Errors**

- `fail(400, "Please ...")` for a mistake of the person. The text says what to do.
- On the screen: `toast.error(errorText(e))`.
- Never hide an error with an empty `catch`, except when you write why.

**Comments**

- Say **why**, not what. "Before, ... happened" is a very good comment: the next person will not bring the bug back.
- Easy English in comments too.

## Do not

- Copy code from Fleetbase or other AGPL projects. We only wanted a similar look.
- Add a library for something small.
- Add a new outside service without adding it to `src/lib/csp.ts`. The browser blocks it.
- Change a migration that is on `main`.
- Turn a test off.
