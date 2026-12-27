# Update the server

```sh
cd cargoms
bash update.sh
```

That is all. It takes a few minutes.

```mermaid
flowchart LR
  A[1. Make a backup] -->|did not work| X[Stop.<br/>Nothing changed]
  A --> B[2. git pull]
  B --> C[3. Build and restart]
  C --> D[4. Wait for the app]
  D --> E[Updated and working]
  D -->|3 minutes, no answer| Y[Shows which log to read]
```

The code is short. Read it one time: `update.sh`.

## Before you update

- [ ] The checks on GitHub are green, also "Full test".
- [ ] Is there a database change in it? Look in `prisma/migrations`. Then be extra careful.
- [ ] Pick a quiet time. The app is away for a short moment while it starts.

## After the update

- [ ] `https://your-domain/api/health` says `"ok": true`.
- [ ] Log in. Open one shipment.
- [ ] Look at Watchdog > System health.

Workers do not need to do anything. If a page looks strange after an update, load it again.

## It went wrong

**The app does not answer.** Read the log:

```sh
docker compose -f docker-compose.yml -f docker-compose.server.yml logs --tail 100 app
```

**You must go back, and there was no database change:**

```sh
git log --oneline -5
git checkout <the change before>
docker compose -f docker-compose.yml -f docker-compose.server.yml up -d --build
```

Later: `git checkout main`, and then `bash update.sh` with the fix.

**You must go back, and there was a database change:** the old code may not understand the new tables. Often the best way is a small fix forward. If not, go back to the old code **and** put the backup back that `update.sh` made at the start. Everything the workers did after it is lost, so talk to the owner first.

**`git pull` says no** ("not possible to fast-forward"): somebody changed files on the server by hand. Look at `git status`. Never change code on the server.

## On a Windows laptop

Double-click `update.bat`. It gets the new code and starts the system with it. When a step does not work, it says "CargoMS is NOT updated" and stops.

The `cargoms` folder can also be inside Ubuntu (WSL, the small Linux in Windows). Windows cannot run commands in such a folder, so `start.bat`, `stop.bat` and `update.bat` then ask Ubuntu to run them.

If you change these files: keep the Windows line ends (`.gitattributes` does it), and keep all steps of `update.bat` in one block `( … )`. `git pull` can change the file while it runs.
