# The project today

This page is honest. It says what is ready, what was never tried in real life, and what you must ask the owner. It was written on **27 December 2026**.

## What is ready

All seven phases of the first plan are built: login and rights, shipments, the airport flow, pick up, messages, tracking and reports, and going live. After that came drivers, loyalty rewards, damage and lost boxes, trips back, money out, TIN and VAT, Telegram alerts, a new customer website, and the driver app for Android.

Everything has automatic tests. GitHub runs them for each change. See [Checks on GitHub](/tests/github).

## What you must check in real life

These parts are built and tested with test programs. **We do not know if they were tried with the real thing.** Ask the owner, and try them.

| Part | What to try |
| --- | --- |
| Twilio (WhatsApp and SMS) | Send a test message from Settings. WhatsApp also needs templates that WhatsApp approved. See `docs/MESSAGES.md` |
| Label printer | Print stickers of 100 × 150 mm on the real printer |
| USB scanner | Scan a real sticker on the Scan page |
| Firebase (alerts on the phones of drivers) | Put the key in Settings, then change a trip |
| Second backup copy | Look in the second place: is there a file from today? |
| Restore | Put a backup back on the demo database. Do this once before you need it |
| VAT percent | The owner must ask the accountant what is right by law |

## Known limits

These are choices, not bugs. The reasons are in `docs/DECISIONS.md`.

- **One company only.** The system is not made for many companies in one database.
- **One copy of the app.** Some counters and caches live in the memory of the app (login limits, the cache of settings, the list of running jobs). Two copies of the app next to each other would each have their own. Read [Speed](/how/speed) before you try that.
- **The website needs internet.** Only the driver app works without it.
- **The driver app is only for Android**, and it sends its waiting scans only while it is open. An item that is cancelled while a driver has no internet can still be given to the airline.
- **Money types are never mixed.** There are no exchange rates. Each report shows each money type alone.
- **English only.**
- **The driver app is not in the Play Store.** The file is given to the drivers by hand.

## What you need from the owner

You cannot get these from the code. Ask for them on your first day.

- [ ] Access to the GitHub repository `kulmiss/cargoms`
- [ ] Is there a live server? If yes: its address, and a login for you
- [ ] Who has the `.env` file of the server
- [ ] The password of the backup files (it must also be on paper)
- [ ] The **signing key** of the driver app, with its passwords. It is not in Git. Without it you can never give an update of the app
- [ ] The accounts: domain, Twilio, Telegram bot, Firebase, cloud storage for backups, the outside checker
- [ ] A super admin account of your own

::: danger Never put these in Git
No password and no key goes into the code, into these docs, or into a chat. See [Rules for safety](/rules/safety).
:::

## How we worked until now

- Every change came in a pull request. The owner merges it with "Create a merge commit".
- Every decision was written in `docs/DECISIONS.md`, with the date.
- Every bug that was fixed got a test. That is why many tests are named after a "hunt" or a "round".

Please go on in the same way.
