# Security

## What we protect

Money, the names and phones of customers, and the trust of the owner. The attackers we think about: a stranger on the internet, a thief with a stolen phone, and a worker who wants to hide something.

## Login

- Passwords are saved only as a hash (bcrypt).
- A login is a long random key. The browser keeps it in a cookie. The database keeps only the hash of it. So a stolen database does not give logins.
- 5 wrong passwords lock the account for 1 hour. The super admin can change both numbers.
- One place that tries more than 10 phones must wait. Workers who logged in from there before can still get in. So nobody can lock out a whole branch.
- Strong accounts (super admin, and everybody who sees all branches) need a second code from their phone.
- "No such phone" and "wrong password" have the same answer. So nobody can find out who has an account.
- Auto logout after 30 minutes without work. A login ends after 30 days.

The code, step by step: [Log in](/code/login). Files: `src/lib/login-guard.ts`, `src/lib/totp.ts`, `src/lib/password-rules.ts`, `src/lib/password-hint.ts`, `src/modules/auth/two-step.ts`.

## Each request

- `route()` checks the login, the feature and the right. See [The life of one request](/how/request).
- **Other websites** cannot send forms with our cookie: `crossSite` in `src/lib/api.ts`.
- **The safety header** (CSP) lets the page load scripts only from our own website: `src/lib/csp.ts`. When you need a new outside service in the browser, you must add it there.
- **After login** we only open pages of our own system: `src/lib/safe-next.ts`.
- **https** is a must on a real address: `src/lib/https.ts`. The app does not start without it.

## Secrets

| Secret | Where it is |
| --- | --- |
| Passwords of the server, database, backup | `.env` on the server |
| Twilio token, Telegram token, Firebase key | Locked in the database (table `Setting`) |
| The key that locks them | `SETTINGS_KEY` in `.env`, or made by `docker/start.sh` |
| The signing key of the driver app | Only with the owner. Never in Git |

`src/lib/secret-box.ts` locks and opens them (AES-256-GCM). A secret is **never sent to the browser again**. The screen only says "A token is saved".

::: danger Do not lose SETTINGS_KEY
Without it nobody can open the saved tokens. Then the super admin must type them again.
:::

## Customers

- The public tracking page shows the steps and the cities. It never shows a name or a phone.
- After some wrong codes it asks for a small sum. After many, the visitor must wait: `src/modules/tracking/guard.ts`.
- Messages have no name of the sender.

## Workers

- The Activity Log cannot be changed or deleted, also not by us. The database stops it.
- The Watchdog tells the owner about strange things: many cancels, big discounts, logins at night.
- The money check compares the counted money with the saved payments.

## Limits against floods

| What | Limit |
| --- | --- |
| JSON | 1 MB |
| Photo | 6 MB, 200 in one hour for each worker |
| The same message again | 4 in one hour |
| "Send again" by one worker | 30 in one hour |

::: tip Check and count in one step
A limit must be checked in the **same step** as the count. If you first look and then count, 50 requests at the same moment all pass. See `countWrong` in `src/modules/auth/two-step.ts`.
:::

## On GitHub

Each pull request is checked for libraries with known holes, for keys in the code (gitleaks), and for API files without a guard. See [Checks on GitHub](/tests/github).

More rules for you: [Rules for safety](/rules/safety).
