# Run CargoMS on a Windows laptop

This guide is in easy steps. You do it one time. After that, you only double-click **start.bat**.

Each laptop has its **own database**. Data is not shared between laptops.

## What you need (one time)

1. **Docker Desktop** — a free program that runs CargoMS in a safe box.
   - Download: https://www.docker.com/products/docker-desktop/
   - Install it. Restart the laptop if it asks.
   - Open Docker Desktop. Wait until it says "Engine running".
2. **Git** — a program that gets the code from GitHub.
   - Download: https://git-scm.com/download/win
   - Install it. You can click "Next" on every step.

## Get the code (one time)

1. Open the **Command Prompt** (press the Windows key, type `cmd`, press Enter).
2. Type these lines. Press Enter after each one:

```
cd %USERPROFILE%\Documents
git clone https://github.com/kulmiss/cargoms.git
cd cargoms
copy .env.example .env
notepad .env
```

3. Notepad opens the settings file. Change these lines:
   - `SUPERADMIN_PHONE` — your phone, like `+251911223344`
   - `SUPERADMIN_PASSWORD` — a strong password
   - `DB_PASSWORD` — a password for the database (letters and numbers only, 20 or more). You never type it anywhere else.
     If CargoMS already runs on this laptop, you can still add it: your data stays.
4. Save and close Notepad.

## Start CargoMS

- Double-click **start.bat** in the `cargoms` folder.
- The first time takes 5 to 10 minutes. Next times are fast.
- Your browser opens:
  - **Real system:** http://localhost:3000 — log in with the phone and password from `.env`.
  - **Demo website:** http://localhost:3001 — dummy data for testing. Password for all demo accounts: `demo1234`.

## Stop CargoMS

- Double-click **stop.bat**. Your data stays safe.

## Get the newest version

- Double-click **update.bat**. It gets the new code from GitHub and restarts CargoMS.
- At the end it says "CargoMS is updated." If it says "CargoMS is NOT updated", read the text above it. The most
  common reasons: no internet, or Docker Desktop is not open.

The 3 files also work when the `cargoms` folder is inside Ubuntu (WSL, the small Linux in Windows).

## Backups

- A copy of both databases and the photos is made every day in the `backups` folder.
- The last 14 days are kept.
- **Password:** the files hold customer names and phone numbers. In `.env` set `BACKUP_PASSWORD` to lock them.
  Write the password on paper. If you lose it, nobody can open the backups.
- **Second copy:** if this laptop breaks or is stolen, the `backups` folder is lost too.
  So send each copy to a second place as well. In `.env` set `BACKUP_COPY_DIR` to a USB disk or to your
  OneDrive or Google Drive folder, like `BACKUP_COPY_DIR="C:/Users/YourName/OneDrive/CargoMS-backups"`
  (use `/`, not `\`). Then double-click **start.bat** again. See "Second copy" in [GOING-LIVE.md](GOING-LIVE.md).

## Problems?

| Problem | What to do |
|---|---|
| start.bat says "Something went wrong" | Open Docker Desktop and wait until it is running. Try again. |
| The page does not open | Wait one more minute, then refresh the page. |
| "Port is already allocated" | Another program uses port 3000 or 5432. Close it, or restart the laptop. |
| I forgot the super admin password | If SMS is set up: press **Forgot password?** on the login page. If not, ask the developer. (Changing `SUPERADMIN_PASSWORD` in `.env` does not help: it is only used the first time.) |

## Messages (WhatsApp and SMS)

Messages need a Twilio account (paid by the company). Without it, CargoMS still works. It just does not send messages.
To turn messages on: log in as the super admin, open **Settings > Messages (Twilio)** and type the keys there. All steps: [MESSAGES.md](MESSAGES.md).
