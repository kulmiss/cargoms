# Update the server

```sh
cd cargoms
bash update.sh
```

That is all. The super admin can also press **Update now** on the page "Update and backup". It does the same.
How to turn the button on: `docs/UPDATE-AND-BACKUP.md`.

```mermaid
flowchart LR
  A[1. Get the code] --> B[2. Full backup]
  B -->|did not work| X[Stop.<br/>Nothing changed]
  B --> C[3. Build.<br/>People still work]
  C --> D[4. Close and copy<br/>the database]
  D --> E[5. Start the new version]
  E --> F[6. Test]
  F -->|works| G[Open again]
  F -->|does not work| Y[Old code and old<br/>database come back]
```

Read it one time: `update.sh`. Test it with `bash scripts/staging/update-test.sh`.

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

**The new version does not start.** You do nothing: the old code and the old database come back by themselves. Why it did not start is in `control/own/failed-app.log`.

**It was cut off** (the power went out). The helper puts the old version back when the server starts. Without the helper: `bash update.sh --recover`.

**You find a mistake later,** when workers have saved new things already. Then a small fix forward is best. The copy from before the update is in `backups/before-update`, but everything that the workers did after it would be lost. So talk to the owner first.

**"The code on this computer was changed by hand":** somebody changed files on the server by hand. Look at `git status`. Never change code on the server.

## On a Windows laptop

Double-click `update.bat`. It gets the new code and starts the system with it. When a step does not work, it says "CargoMS is NOT updated" and stops.

The `cargoms` folder can also be inside Ubuntu (WSL, the small Linux in Windows). Windows cannot run commands in such a folder, so `start.bat`, `stop.bat` and `update.bat` then ask Ubuntu to run them.

If you change these files: keep the Windows line ends (`.gitattributes` does it), and keep all steps of `update.bat` in one block `( … )`. `git pull` can change the file while it runs.
