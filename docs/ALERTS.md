# Phone alerts: know at once when something stops working

CargoMS can send a **Telegram** message to your phone when something important breaks,
and again when it is fixed. Telegram is a free chat app.

There are two parts. Please set up both:

1. **Alerts from the app.** The app checks itself every 2 minutes and tells you on Telegram.
2. **The outside checker.** A free website that waits for a small "I am alive" call from the app
   (we call it a *heartbeat*). If the calls stop, it tells you on Telegram.
   This works even when the whole server is off, so the app can not send anything itself.

It takes about 15 minutes. You need: a phone with Telegram, and access to the server's `.env` file.

---

## What you will get

| Message | What it means | What to do |
|---|---|---|
| ⚠️ The database is not answering | Workers can not save or find items. | Tell your IT person now. Often `docker compose restart db` fixes it. |
| ⚠️ SMS and WhatsApp are not working | Messages fail, none were sent in 30 minutes. | Open your Twilio account. Check that it has money and is turned on. |
| ⚠️ The daily backup is not working | No good backup for more than 30 hours. | Tell your IT person. See "Backups" in GOING-LIVE.md. |
| ⚠️ The second backup copy is not working | The backup was not sent to the second place (cloud or folder) for more than 30 hours. | Tell your IT person. Check the `BACKUP_` values in `.env`, or that the USB disk is there. |
| ⚠️ The server disk is almost full | Less than 10% (or 2 GB) is free. | Tell your IT person to free space or buy a bigger disk. |
| ⚠️ Many errors in the system | Workers may see "Something went wrong". | Open Watchdog > System health. Tell your IT person. |
| ✅ ... fixed now | The problem is gone. | Nothing. |
| (from the outside checker) CargoMS is DOWN | The server is off, has no internet, or the app or database stopped. | Tell your IT person now. |

A problem that stays is sent again every 6 hours, so your phone is not flooded.
The same alerts also show in the bell and on the **Watchdog** page in the app.

---

## Part 1: Alerts from the app (Telegram bot)

A *bot* is a small Telegram account that a program uses to send messages.

**Step 1. Make your bot**
1. Open Telegram. Search for **@BotFather** (it has a blue tick). Press **Start**.
2. Send `/newbot`.
3. Type a name, for example `CargoMS Alerts`.
4. Type a user name that ends with `bot`, for example `mycargo_alerts_bot`.
5. BotFather sends you a **token** (a long key, like `7123456789:AAH...`). Keep it secret.

**Step 2. Find your chat ID** (the number of the person who gets the alerts)
1. In Telegram, search for your new bot and press **Start**. Send it any message, like `hi`.
2. On a computer, open this address (put your token in place of `TOKEN`):
   `https://api.telegram.org/botTOKEN/getUpdates`
3. Look for `"chat":{"id":` and copy the number after it, for example `123456789`.

More than one person? Each person presses **Start** on the bot and sends `hi`. Then open the address again
and copy each number. Or make a Telegram **group**, add the bot to it, send `hi` in the group, and use the
group number (it starts with a minus, like `-1001234567890`).

**Step 3. Put it on the server**
Open the `.env` file in the cargoms folder on the server and fill in:

```
TELEGRAM_BOT_TOKEN="7123456789:AAH..."
TELEGRAM_CHAT_ID="123456789"
```

Several people: `TELEGRAM_CHAT_ID="123456789,987654321"`. Then start the app again:

```
docker compose -f docker-compose.yml -f docker-compose.server.yml up -d
```

**Step 4. Test it**
Log in as the owner. Open **Watchdog > System health**. Press **Send a test alert**.
You should get a Telegram message in a few seconds.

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
7. Start the app again (the same command as in Part 1, Step 3).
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
- Settings in `.env`: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (comma list), `HEARTBEAT_URL`.
  All are optional. Without them, alerts only show in the bell and on the Watchdog page.
- The heartbeat is a plain GET request, sent only when the app AND the database work.
- Repeats: a problem is sent again after 6 hours if it is still there (saved as a bell alert with key
  `outside:<name>`, so a restart does not send it again).
- Test without a real Telegram: `scripts/test-server.sh` and the staging copy point Telegram to a fake server.
