# Update and backup with a button

Menu: **Setup > Update and backup**. Only the super admin sees it. It does not work on the demo website.

## Turn on the "Update now" button (one time)

The website has no power over the server. This is on purpose: a person who breaks into the website can not take the
server. A small **helper** program on the server does the update. Turn it on one time.

1. Get this version the old way, one last time (`bash update.sh`, or `update.bat`, or your own commands).
2. In the `cargoms` folder on the server (on Windows: in Ubuntu), run:
   ```
   bash update-helper.sh install
   ```
   It may ask for your computer password.
3. Open the page **Update and backup**. After a few seconds the button works.

The helper starts by itself when the computer starts. `bash update-helper.sh status` shows if it runs, and
`bash update-helper.sh remove` takes it away.

**Windows:** the `cargoms` folder must be inside Ubuntu (WSL). If the command says that systemd is missing, it shows
3 easy steps to turn it on.

## Release a new version

1. Merge the pull request on GitHub (into `main`). That is the release. There is no file to send.
2. **Look at the checks of `main` on GitHub. Are they green?** Then go on.
3. Open **Update and backup**. Press **Look for a new version**. (The helper also looks every 6 hours.)
4. Read the list of changes. Press **Update now**, and type your login password.

## What one press does

| Step | Can people work? |
| --- | --- |
| 1. Get the new code | Yes |
| 2. Make a full backup. If it does not work, the update stops | Yes |
| 3. Build the new version (some minutes) | Yes |
| 4. Close the system, and copy the database one more time | No. They see "Updating, please wait" |
| 5. Start the new version. It changes the database, if needed | No |
| 6. Test it, and open the system again | Yes, from here |

The closed time is about 1 to 3 minutes. A half-filled form stays on the screen.

**If something goes wrong,** the old code comes back by itself. If the new version was started already, the old database
comes back too. Nothing is lost, because nobody could save. The same happens when the power goes out in the middle: the
helper puts the old version back when the computer starts again.

**The page says "Needs help":** going back did not work either. This is very rare. The system stays closed, so nobody
saves on wrong data. The last log is `control/own/last-run.log`. The copies are in `backups/` and
`backups/before-update/`. Look at the log, repair the problem, and run `bash update.sh --recover`.

## No conflicts, no lost data

- Never change code on the server. Change it only in GitHub. The update stops if the code on the server does not fit.
- Company name, logo, prices and texts are settings in the database. They are not in the code.
- A new version **adds** to the database. It does not delete old data in the same update.
- A new version of PostgreSQL itself (the database program) can not go through the button. Do that by hand.

## Make a backup file

Press **Make a backup file**. Choose a password for the file (12 letters or more). The system makes one zip file:

| Folder | What |
| --- | --- |
| `database/` | All shipments, customers, workers and settings |
| `photos/` | All photos and logos (you can leave them out) |
| `code/` | The program, exactly the version on the server |
| `excel/` | Lists to read: shipments, customers, payments |
| `secrets/` | The `.env` file and the settings key, with all passwords and keys |
| `READ-ME.txt` | How to put everything back |

- **The file is the key to everything.** Keep it like cash. Do not send it by email or WhatsApp.
- **Write the password on paper.** If it is lost, nobody can open the file.
- The names of the files inside can be seen without the password. What is in them can not.
- Windows can not open it by itself. Use the free program **7-Zip** (7-zip.org).
- To download, type your login password again. The Activity Log shows who made and downloaded a file.
- The file is deleted from the server after 24 hours. A download that stops can go on where it was.
- Photos in cloud storage (`STORAGE="s3"`) are not in the file. The demo website is not in it.
- The daily backup and its second copy still work by themselves. This button does not replace them.

## Put a backup file back

On a **new, empty** computer or server with Docker (Ubuntu):

```
sudo apt install p7zip-full
7z x full-backup_2026-12-28_1200.zip
bash code/restore-everything.sh
```

It makes a new folder `cargoms`, puts everything back and starts. It never writes over a system that is there already.
Then turn the old system off: two systems with the same keys send every message two times.

**Practice it one time before you need it.** On your own computer, stop your system first (`docker compose stop`), then:

```
bash code/restore-everything.sh --practice --to ~/cargoms-practice
```

This copy opens at http://localhost:3000. It has no keys for messages, so no customer gets an SMS from it.
It also has no key of the cloud storage: photos that are kept in the cloud may not show in this copy.
To remove it: `cd ~/cargoms-practice && docker compose down -v`, and delete the folder.

## For the developer

- `update.sh` does the whole update. The button and `bash update.sh` do the same.
- `update-helper.sh` reads the note `control/in/request`. It knows only two jobs: `check` and `update`.
- `control/out/` is what the app reads. The file `closed` there stops all saving (`src/lib/updating.ts`, `src/proxy.ts`).
- `docker/whole-backup.sh` runs in the backup box and makes the zip file.
- `bash scripts/staging/update-test.sh` tests all of this with real Docker boxes. GitHub runs it for every pull request.
