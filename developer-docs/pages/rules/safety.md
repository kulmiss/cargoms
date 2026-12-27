# Rules for safety

How the protection works is on [Safety](/how/security). This page is what **you** must do.

## Secrets

- A password or key is never in the code, in a test, in a picture, in a chat or in these docs.
- On a computer: in `.env`. Typed by the super admin: locked with `src/lib/secret-box.ts`.
- A secret that is saved is **never sent to the browser again**. The screen says "A token is saved".
- Did a key get into Git? Deleting the line is **not enough**: it stays in the history. Make a new key at once and turn the old one off.

## In every API address

- Check the right **and** the branch.
- Check everything that comes in. The screen is not a guard: anybody can send anything.
- Never trust an amount, a branch or a name from the browser. Work it out again.
- Say "not found" for a thing of another branch.
- Limit guessing. Count and check in **one** step, so 100 tries at the same moment do not all pass.

## On screens

- Never use `dangerouslySetInnerHTML` with a text that a person typed.
- Labels on the map are read as HTML. Never give a name to them directly.
- Links to other places: only `https`, `tel:` and `wa.me`.

## Customer data

- Names and phone numbers are private. Do not write them into the server log.
- Backup files hold all of them. So set `BACKUP_PASSWORD`.
- **Never copy the real database to your laptop.** Use the demo data. To find a problem with real data, look on the server, and only look.
- Pictures for a guide: only from the demo.

## Accounts

- Each developer has an own account on GitHub and on the server.
- The owner, not the developer, owns the accounts of the domain, the server, Twilio, Firebase and GitHub.
- When a developer leaves: take the access away, and change the passwords in `.env` that the person knew.

## When you think somebody broke in

1. Do not turn the server off. Take the internet away with the firewall, but keep your own door (22).
2. Tell the owner at once.
3. Make a backup of now and keep it apart. It shows what happened.
4. Look at the Activity Log, at "Online now", and at `docker compose logs app`.
5. Change **all** secrets: `.env`, Twilio, Telegram, Firebase, and the passwords of the super admin and the owner. Log everybody out.
6. Build a new server from the code and a good backup. Do not only "clean" the old one.
