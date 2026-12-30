# Phone alerts: know at once when something stops working

CargoMS can send a **Telegram** message to your phone when something important breaks,
and again when it is fixed. Telegram is a free chat app.

There are two parts. Please set up both:

1. **Alerts from the app.** The app checks itself every 2 minutes and tells you on Telegram.
2. **The outside checker.** A free website that waits for a small "I am alive" call from the app
   (we call it a *heartbeat*). If the calls stop, it tells you on Telegram.
   This works even when the whole server is off, so the app can not send anything itself.

It takes about 15 minutes. You need: a phone with Telegram, and the super admin login. For part 2 also the server's `.env` file.

---

## What you will get

| Message | What it means | What to do |
|---|---|---|
| ⚠️ The database is not answering | Workers can not save or find items. | Tell your IT person now. Often `docker compose restart db` fixes it. |
| ⚠️ SMS and WhatsApp are not working | Messages fail, none were sent in 30 minutes. | Open your Twilio account. Check that it has money and is turned on. |
| ⚠️ The daily backup is not working | The last backup failed, or there was no good one for more than 30 hours. | See "Backups" in GOING-LIVE.md. Look at `docker compose logs --tail 50 backup`. |
| ⚠️ The second backup copy is not working | The backup was not sent to the second place (cloud or folder) for more than 30 hours. | Tell your IT person. Check the `BACKUP_` values in `.env`, or that the USB disk is there. |
| ⚠️ The server disk is almost full | Less than 10% (or 2 GB) is free. | Tell your IT person to free space or buy a bigger disk. |
| ⚠️ Many errors in the system | Workers may see "Something went wrong". | Open Watchdog > System health. Tell your IT person. |
| ✅ ... fixed now | The problem is gone. | Nothing. |
| (from the outside checker) CargoMS is DOWN | The server is off, has no internet, or the app or database stopped. | Tell your IT person now. |

A problem that stays is sent again every 6 hours, so your phone is not flooded.
The same alerts also show in the bell and on the **Watchdog** page in the app.

**The two backup alerts are a little different:**
- In the app, only the **super admin** sees them. Each problem is in the bell one time, until it works again.
- They come only when the problem is there for 30 minutes. After a computer wakes up, the system first makes a new backup.
- On Telegram, everybody in your Telegram list gets them.

You can also get (turn them on or off in **Settings > Rules**):

| Message | What it means |
|---|---|
| ✅ The daily backup worked | One short message after each good backup: the time, the size, if it has a password, and if the second copy worked. |
| 🔒 The backup file | The database file itself, locked with your backup password. See "The backup file on Telegram" below. |
| 🔔 Money given back, big discount, account locked | Someone gave money back, gave more than 20% off, or an account was locked after wrong passwords. At most 15 minutes after it happens. |
| 🔔 A branch did not confirm its money | The money check of a past day is still open. It comes after 10:00 the next day, at most one time a day for each branch. |
| 📊 The day in one message | The numbers of the day. This one is off at first. |

---

## Part 1: Alerts from the app (Telegram bot)

A *bot* is a small Telegram account that a program uses to send messages.

**Step 1. Make your bot**
1. Open Telegram. Search for **@BotFather** (it has a blue tick). Press **Start**.
2. Send `/newbot`.
3. Type a name, for example `CargoMS Alerts`.
4. Type a user name that ends with `bot`, for example `mycargo_alerts_bot`.
5. BotFather sends you a **token** (a long key, like `7123456789:AAH...`). Keep it secret.

**Step 2. Write to your bot**
In Telegram, search for your new bot, press **Start** and send `hi`. Each person who wants the messages does this.
Or make a Telegram **group**, add the bot to it, and send `/start` in the group.

**Step 3. Put it in CargoMS**
1. Log in as the **super admin**. Open **Settings > Telegram**.
2. Paste the token in **Bot token**.
3. Press **Find who wrote to the bot**. Press **Add** next to your name. Add only people you know.
4. Press **Save Telegram**.

No file to change, and no restart. The token is locked (encrypted) in the database. It is never shown again.

**Step 4. Test it**
On the same page press **Send a test alert**. You should get a Telegram message in a few seconds.
(The owner can do this too: **Watchdog > System health**.)

**Another way: the `.env` file.** It is used only when nothing is saved in Settings > Telegram.

```
TELEGRAM_BOT_TOKEN="7123456789:AAH..."
TELEGRAM_CHAT_ID="123456789"
```

Several people: `TELEGRAM_CHAT_ID="123456789,987654321"`. Then start the app again:

```
docker compose -f docker-compose.yml -f docker-compose.server.yml up -d
```

---

## The backup file on Telegram

After each good daily backup, CargoMS can send the database file to your Telegram. Then you have a copy on your phone.

- **It is sent only when it is locked.** Set `BACKUP_PASSWORD` in `.env` first (see "Password for the backup files" in [GOING-LIVE.md](GOING-LIVE.md)). Without a password, no file is sent, and the message tells you why.
- **Only one person gets the file:** the first person in the list. To choose another person: **Settings > Telegram > Who gets the backup file?** (or `TELEGRAM_BACKUP_CHAT_ID` in `.env`). A group never gets the file by itself.
- **Size:** a Telegram bot can send a file of 50 MB at most. A bigger file is not sent, and the message tells you. Photos are never sent (too big). So also set up the **second copy** in GOING-LIVE.md. Telegram is an extra copy, not the main one.
- If Telegram cannot be reached, CargoMS tries again for about 2 hours.
- To put the file back: download it on the server into the `backups` folder, then follow "Put a backup back" in GOING-LIVE.md.

---

## Part 2: The outside checker (healthchecks.io)

We use **healthchecks.io**. It has a free plan. (Please check their price page yourself before you start.
Prices and rules can change.)

1. Go to https://healthchecks.io and make a free account.
2. Press **Add Check**. Name it `CargoMS server`.
3. Set **Period** to `5 minutes` and **Grace time** to `5 minutes`.
   (The app calls every 2 minutes. If no call comes for 10 minutes, you get an alert.)
4. Copy the **ping address** of the check. It looks like `https://hc-ping.com/1a2b3c4d-...`.
5. Go to **Integrations**, choose **Telegram**, and follow the steps there. They use their own bot.
6. Put the ping address in the `.env` file on the server:

   ```
   HEARTBEAT_URL="https://hc-ping.com/1a2b3c4d-..."
   ```
7. Start the app again (the same command as in Part 1, "Another way").
8. After a few minutes the check on healthchecks.io turns **green** ("up").
   On the Watchdog page you see **Outside checker is set up**.

**Test it once:** on the server run `docker compose stop app`. After about 10 minutes you get a
"DOWN" message on Telegram. Then run `docker compose start app`. You get an "UP" message.
(Do this at a quiet time, because workers can not use the system while the app is stopped.)

**Another choice:** you can also use UptimeRobot (https://uptimerobot.com). There you add a
"HTTP monitor" for `https://your-address/api/health`. This page answers "ok" when the app and the
database work. Please check their free plan rules, because they may change.

---

## For the IT person

- Code: `src/modules/outside-alerts/` (checks every 2 minutes, job `outside.alerts`).
- The backup message and file: `src/modules/outside-alerts/backup-report.ts` (job `backup.report`, every 10 minutes).
- The bot token and chat numbers: `telegram-config.ts`. Settings > Telegram wins, then `.env`. When the database is down, the last known values are used.
- Settings in `.env`: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (comma list), `TELEGRAM_BACKUP_CHAT_ID`, `HEARTBEAT_URL`.
  All are optional. Without them, alerts only show in the bell and on the Watchdog page.
- The heartbeat is a plain GET request, sent only when the app AND the database work.
- Repeats: a problem is sent again after 6 hours if it is still there (saved as a bell alert with key
  `outside:<name>`, so a restart does not send it again). The backup alerts: see `hasWaited` in `problems.ts`.
- Test without a real Telegram: `scripts/test-server.sh` and the staging copy point Telegram to a fake server.
