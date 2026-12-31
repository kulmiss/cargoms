# CargoMS – Decisions

## Business
- Branch-to-branch cargo/express. Individuals only. No door-to-door.
- ~10 cities in Ethiopia, ~10 branches each. Branches in a few nearby countries.
- All transport between cities and countries: Ethiopian Airlines cargo. Staff drop items at the cargo terminal and collect on arrival, then bring to branch.

## Users
- Roles: super admin (owner of system), owner, plus needed roles (proposed: country manager, branch manager, counter clerk, cargo/airport handler, accountant read-only).

## Money
- Prices set by owner: per item, per kg for large/heavy, fixed price for categories (passport, laptop...).
- Payer: sender now or receiver at pickup.
- Cash or mobile/bank transfer; staff must photo the payment proof.
- Each country has its own currencies (Ethiopia ETB; Somalia USD + shilling...).
- No storage charges. Uncollected items: branch contacts owner/admin, who decides return or keep.
- (changed) Daily money check: see Extra below.

## Pickup & messages
- Pickup needs code + ID.
- Twilio for SMS and WhatsApp to sender and receiver at creation and arrival.

## Design & product
- English only.
- Look/feel close to Fleetbase style, own build (not a pixel copy).
- Branding settings page: logo, name, slogan, colors.
- Printed receipt + QR sticker. Public tracking page.
- No offline mode. Must be ultra fast and smooth. Mobile apps later.

## Tech (recommended)
- Next.js + TypeScript, Tailwind, PostgreSQL + Prisma, cloud file storage, Twilio, Vercel + managed Postgres near Ethiopia. Clean API for future React Native apps.

## Phases
1 Foundation, 2 Shipments, 3 Airport flow, 4 Pickup, 5 Messages, 6 Tracking & reports, 7 Launch.

## 30 questions – answers
- Q1: One shipment can have many items/boxes; one code, a sticker per box.
- Q2: Weigh only large/heavy items; weight optional, required for per-kg prices.
- Q3: Record contents description and declared value.
- Q4: Owner-set forbidden items list; clerk gets a warning (not blocked).
- Q5: Clerk can edit until dispatch; cancel needs branch manager.
- Q6: Branch manager can give discounts, reason recorded.
- Q7: Tracking code includes origin city code, e.g. ADD-48213.
- Q8: Pickup code = tracking code (ID check at pickup is the safeguard).
- Q9: Public tracking shows status, cities, dates; no names/phones.
- Q10: Each airport batch stores flight number and air waybill number.
- Q11: Record airline cost per batch to see profit per route.
- Q12: Arrival confirmed twice: airport staff scan at terminal, branch scans on receipt.
- Q13: (changed 18 Dec 2026) Damage reports: workers with the "Report damaged items" right report damaged boxes (one or many) with 1 to 4 photos, any time before pick up. No levels. The owner decides: pay the customer (amount only written down, not in the money check), fix it, or no action. The item is not stopped. No SMS to customers, not on the public tracking page. A Damage page with filters, and a Damage report per branch.
- Q14: Someone else may collect only if receiver approves (SMS reply or call); ID checked only.
- Rule: Very easy English everywhere, in chat and in the system (buttons, SMS, help).
- Q15: Worker only checks the ID. Nothing about the ID is recorded.
- Q16: No signature at pickup; worker presses Done.
- Q17: Owner sets in settings the number of days before an item counts as not picked up.
- Q18: No exchange rates; each country's money shown alone.
- Q19: Receiver-pays shipments priced in the pickup country's money.
- Q20: Branch manager sees today's branch income on home page.
- Q21: Not sure about tax; start with simple receipt, add TIN/VAT later. (26 Dec 2026: added, see "TIN and VAT" below)
- Q22: WhatsApp first; if it fails, send SMS (Twilio).
- Q23: Only 2 messages: when saved, and when ready to pick up.
- Q24: Owner can edit message texts in settings.
- Q25: Each worker belongs to one branch only.
- Q26: Full history of who did what and when.
- Q27: Workers log in with phone + password.
- Q28: Reports: money per branch, items per branch, not picked up items (all).
- Q29: Home page map of branches and items on the way.
- Q30: Light and dark theme, with a switch.
- Q31: Only owner/super admin can change prices.
- Q32: Prices can differ per route (from city to city).
- Q33: Save customers; typing phone fills in their name.
- Q34: Printable item list (manifest) for each flight batch.
- Q35: Printer not decided; support both label printer (100x150mm) and A4.
- Q36: QR scanning by phone camera and USB scanner.
- Q37: Refund after payment: branch asks owner, owner decides each time.
- Q38: Owner alerts inside the system (bell icon).
- Q39: Owner has a domain (name to be shared later).
- Q40: Owner can turn a branch off for a while (no new items, not selectable).
- Q41: Sender picks the exact pickup branch in the receiver's city.
- Q42: No moving items between branches in the same city.
- Q43: No hub. Each branch takes its own items to the airport and collects its own on arrival.
- Q44: Not needed (no hub).
- Q45: Owner sets a max weight; worker warned above it.
- Q46: Same price for all customers; no special customer prices. (19 Dec 2026: one exception, loyalty rewards. See "Customer loyalty rewards" below.)
- Q47: Workers can search shipments by phone number or code.
- Q48: Workers can log in any time.
- Q49: Daily backup of all data.
- Q50: Reports export to Excel and PDF.
- Q51: Sender gets printed receipt and message.
- Q52: Receiver message shows only code and branch, not sender name.
- Q53: Sender gets a message when the item is picked up (3rd message).
- Q54: Owner sees all branches; branch staff see only their own branch.
- Q55: Receiving branch sees a list of items on the way to them.
- Q56: Account locks after 5 wrong passwords; manager unlocks. (17 Dec 2026: the lock lasts 1 hour, then opens by itself. The super admin can change both numbers in Settings > Login safety: 3 to 20 wrong passwords, 5 minutes to 1 day.)
- Rule (17 Dec 2026): never block a whole branch at login. One internet address that types wrong passwords for more than 10 different phone numbers in 15 minutes waits 15 minutes, but only for new people: workers who logged in from that address in the last 30 days still get in.
- Q57: Workers reset their own password with an SMS code.
- Q58: Owner can switch in settings between normal and Ethiopian calendar dates.
- Q59: Each country uses its own time zone.
- Q60: No in-app help guide; owner trains workers.
- Q61: Sender and receiver phones both required.
- Q62: Phone numbers checked by country format.
- Q63: One destination city per batch.
- Q64: Item photo optional when saving.
- Q65: Items left behind by airline handled by hand; no special step. (changed 26 Dec 2026: a box that never comes can be marked as lost, see "Lost boxes" below)
- Q66: After arrival scan, system lists items missing from the batch.
- Q67: No item size field; only weight and category.
- Q68: Use the name CargoMS for now; changeable on branding page.
- Q69: Start empty, no sample data.
- Q70: Owner has an existing GitHub repo (name pending).
- Q71: Only super admin can add countries.
- Q72: Same price whoever pays.
- Q73: Tracking page shows pickup branch phone number.
- Q74: All pages work well on phone screens.
- Q75: (changed) No airport worker role. Branch staff handle airport.
- Q76: Branch manager makes the batch (one batch per branch per flight).
- Q77: (changed) No country manager role.
- Q78: (changed) No accountant role.
- Q79: (changed) Refunds and returns approved by owner only.
- Q80: (removed) No airport worker role.
- Q81: 50 to 200 workers at start; medium hosting.
- Extra: Owner/super admin can create custom roles, tick permissions for each, and give roles to users. The 7 roles above come ready-made.
- Q82: Super admin and owner can create roles and change permissions.
- Ready-made roles (4): super admin, owner, branch manager, counter worker. More can be made on the Roles page.
- Q83: Counter workers see all shipments of their branch.
- Q84: Only owner/super admin add workers.
- Q85: (removed) No airport worker role.
- Q86: (changed) Branch staff collect their items at the airport and scan them in at the branch.
- Q87: (changed) Branch staff take their own items to the airport.
- Q88: (changed) Branch manager makes the batch.
- Q89: No flight schedule; airport worker types flight number each time.
- Extra: System must be easy to extend with new features (modules/plugins; type pending Q94).
- Q94: Modules with on/off switches on a Modules page; each feature in its own folder. No plugin store.
- Extra: Feature Switches page. Every feature has an ON/OFF toggle, works instantly (no restart). Smart: warns about linked features, turns needed ones on/off together, core features (login, shipments) locked ON, change history saved. Super admin only.
- Extra: Activity Log records every action: who, what, when, which branch, old and new values. Cannot be edited or deleted. Searchable and filterable.
- Q95: Feature Switches page: super admin only.
- Q96: Activity Log: super admin and owner see all; branch managers see their own branch.
- Q97: Auto logout after idle time; owner sets minutes in settings.
- Q98: Workers can be logged in on several devices at once.
- Q99: Owner can log a worker out of all devices.
- Q100: Leaving worker's account is turned off; history kept.
- Q101: Shipments archived after 2 years, still searchable.
- Q102: Feature switches are all-or-nothing (no per-branch).
- Q103: Home page differs per role.
- Q104: Quick search box on every page (code, phone, name).
- Q105: Live sound/pop-up alert when new items are coming to the branch.
- Q106: Keyboard shortcuts for counter work.
- Q107: Remember last city/branch picked by each worker.
- Q108: Live price shown while filling the form.
- Q109: Worker presses Print (no auto print).
- Q110: Resend message button for workers.
- Q111: Default brand color blue (changeable).
- Q112: Side menu: worker can switch between full and icon-only.
- Q113: Lists: tables on PC, cards on phone.
- Q114: Shipment details open in a side panel.
- Q115: Clean modern font (Inter).
- Q116: Dashboard shows simple charts (items and money per day).
- Q117: Status colors (saved gray, on the way blue, ready green, late red).
- Q118: Login page shows logo and an uploaded picture.
- Q119: Tracking page uses the same branding.
- Q120: Public page lists all branches with address and phone.
- Q121: No public price list; prices only at the counter.
- Q122: Tracking page has anti-guessing protection (captcha after many wrong codes).
- Q123: Very short messages (1 SMS, 160 letters).
- Q124: Messages include a short tracking link.
- Q125: Owner sees message count and cost per month.
- Q126: Failed messages retry, then alert the branch.
- Q127: Single company only (not SaaS).
- Q128: (changed) Yes, a full demo website for testing, filled with demo dummy data (separate from the real system).
- Q129: No 2-step login; password only.
- Q130: Phase 1 fast with basic look; polish later.
- Q91: Batch steps shown: at branch, at airport, flying, arrived, at pickup branch.
- Q92: 'Ready to pick up' message sent only after the branch scans the item in.
- Extra: Late item alerts (item slower than normal on its route -> alert in bell). Smart reports: busiest routes, slowest branches, best days. Both in Phase 6, as modules.
- Extra: Watchdog page (module): system health (up/slow/errors) + suspicious activity (many cancels, big discounts, odd-hour logins, money edits). Alerts in bell. Health part in Phase 7, activity part in Phase 6.
- Extra: Speed is top priority. Must feel instant: instant UI updates, preloading, caching, small pages, fast search, server near Ethiopia, speed budget checked every phase.
- Rule: Speed must never remove or reduce any feature. Every feature stays; it is built fast.
- Extra: Daily money check (module, Phase 2). Day end: system shows expected cash and each mobile money type with payment photos; branch manager types real amounts and confirms; differences flagged to owner and Watchdog; confirmed days locked.
- Daily money check detail: manager checks each counter worker's money first, then confirms the branch total.
- Demo website starts in Phase 1 and grows each phase with dummy data (7 phases kept).
- Extra: Must run locally on owner's PC too (simple setup guide + one-command start with Docker).
- Local: Windows. Can run on two Windows laptops; code synced via GitHub.
- Local: each laptop has its own separate local database (not shared).

## Changes after the first version (14 Dec 2026)

- **New role: Driver.** He takes flight batches to the airport and brings them back. He works for all branches in his city (later a city can have more drivers).
- The branch manager picks the driver for each batch. If a city has only one driver, he is picked by himself.
- Driver scans: **one time at the airport** when he gives boxes to the airline, and **one time at the airport** when he collects boxes. The branch still scans boxes in when they arrive.
- The driver types the **air waybill number** and can take a photo of the paper. The arrival driver sees the number.
- The driver only sees "My trips" and Scan. No money, no prices, no customers, and he is not in the daily money check.
- **The "Flying" step is removed.** Batch steps: At branch, At airport, Arrived, At pickup branch. The batch is "At airport" by itself when the last box is given to the airline.

## New look for the staff and admin screens (15 Dec 2026)

- The staff and admin screens look like Fleetbase (the look only). We wrote our own code. We did not copy Fleetbase code or its logo (its license is AGPL).
- Customer pages (/track and /t/CODE) do not change. They stay light.
- Light and dark both work. A new person gets the theme of their phone or computer. They can still switch.
- The top bar is dark blue in light mode and in dark mode. The side menu follows the theme.
- One side menu with all pages in groups (Shipments, Moving goods, Money, Owner, Setup). Groups open and close. The menu can shrink to icons only.
- A big blue "New shipment" button is on top of the menu (only for roles that can save items).
- Every list is a data table: search, sort, filter, show or hide columns, pages. 25 rows at first (25, 50 or 100).
- Each worker's table choices (hidden columns, rows per page) are kept on their account.
- Tick boxes on the Shipments list only, to add many items to a flight batch at once. The server still checks each item.
- No Excel export from the lists (the Reports page still has its own download).
- On a phone, lists show simple cards.
- Shipments has a Board view: one column for each step. Cards cannot be dragged, because some steps need a scan or a check. Each card has a button that opens the right screen for the next step, only if the role may do it.
- The Home page has colored number cards, money cards for each money type, the live map (for the owner) and charts.
- Quick search (Ctrl K) also finds pages, not only item codes, customers and workers. It only shows pages the role can open.

## Names on each item (16 Dec 2026)

- Each item keeps the sender and receiver names that were typed for it.
- The customer record (one per phone) keeps the newest name. It is used to fill the form next time.
- Before, typing a known phone with a new name changed the name on all older items of that person. At pickup the worker checks the ID against the receiver name, so an old item could show the wrong name.
- Changing the receiver on one item changes only that item. Changing a customer's name on the Customers page changes only the customer record, not old items.
- Search by name looks at the names on the items. Search by phone looks at the customer phone.

## Money rules: refunds and money type (16 Dec 2026)

The owner said: "Do what you recommend."

- **Refunds come out of the branch that took the money.** Any branch (sending or pickup) can ask the owner for a refund. When the owner says yes, the money goes back from the branch that took it, in the same money type. Why: before, the money came out of the branch that asked. A pickup branch in another country could have to give back money it never took, in another country's money. Then its daily money check was wrong.
- **A branch takes money only in its own country's money.** A "receiver pays" item is priced in the pickup country's money (Q19). If that is another country's money, the sending branch cannot take the payment. The receiver pays at the pickup branch. If the sender wants to pay, cancel the item and save it again with "Sender pays". Why: a branch should never hold money of another country. Its money check would show money it cannot use. Inside one country (same money) the sending branch can still take the payment.

## Customer loyalty rewards (19 Dec 2026)

The owner said yes to this plan.

- **Who counts:** only the sender, by phone number, in all branches and countries. Everyone starts from 0 (old shipments do not count).
- **When:** every Xth shipment (the 10th, 20th, 30th...) gets a discount off the whole price. The count never starts again. The owner or super admin sets X (2 to 1000) in Settings > Loyalty.
- **Levels:** the owner adds up to 10 levels. Each has a name, the shipment it starts at, a discount (1% to 50%, never more) and a badge color. The level of the shipment decides the %. Example: Bronze from 1 (10%), Silver from 50 (15%), Gold from 100 (20%).
- **At the counter:** typing the sender phone shows "This customer has sent 9 shipments. This is number 10. This customer gets 10% off." The price goes down by itself. If not ready: "After this one, 2 more shipments to get 10% off."
- **Remove:** workers with the new right "Remove loyalty discount" (branch manager, owner, super admin) can set it to 0 with a reason. The reward is not lost: the next shipment gets it.
- **Cancel:** a cancelled shipment does not count. If it used a reward, the reward comes back (only once).
- **Badge:** a small star with the shipment count, in the level color, next to the customer (counter, Customers page, shipment page). Green "10% off" when the next shipment gets the discount.
- **Money:** the loyalty discount is its own line on the shipment and the receipt. The daily money check shows the loyalty discounts of the day (only to read; the money taken is already the lower price). Report: Reports > Loyalty discounts.
- **Off:** when loyalty is off, shipments are not counted and no discount is given. Turning it on again goes on from the saved counts.
- **Safety:** if the discount changed between the screen and Save (another branch saved for the same customer, or the owner changed the settings), the save stops with "Please check the price and save again". Two saves at the same moment get different numbers (never two 10th shipments).
- **Speed:** each customer keeps 2 saved numbers (shipments counted, rewards used). The counter reads them; it never counts old shipments.
- No SMS, and nothing on the public tracking page.
- **Starting numbers (seeded):** every 10th shipment; Bronze from 1 (10%), Silver from 50 (15%), Gold from 100 (20%). Real system: off until the owner turns it on. Demo: on, and the demo items are counted so badges show at once. A saved owner choice is never changed by the seed.

## Returned items and flight batches (21 Dec 2026)

The owner said: "Do what you recommend."

- **A returned item leaves its flight batch.** When the owner says yes to a return and the item is still at the sending branch, it is taken out of its flight batch, like a cancelled item. Why: before, it stayed in the batch. The batch never went "At airport" by itself, and the arrival branch saw its box as missing.
- **If a box is already with the airline, the return waits.** The owner's "yes" is refused with an easy message, and the question stays open. The item flies, and the owner can decide again when it arrives.
- **The batch goes "At airport" by itself** also when an item is cancelled, returned or taken out, and every box left in the batch is already with the airline.

## Fewer clicks, returns, money out, reminders (22 Dec 2026)

The owner said: "Do all the recommended."

- **Printing:** one button prints the receipt and all stickers. Each computer remembers its paper (label printer or A4).
- **Flight batch:** the Flight batches page shows the items that wait, for each city. "Make batch" adds all of them.
- **Change all prices:** by a percent, for all or for one category or money type. The new prices show first. A second click never adds the percent two times. Saved items keep their price.
- **Wrong category or weight:** a branch manager can fix it before the item leaves (the same right as "Cancel shipments"). Price up: the sender pays the rest now, or the receiver pays the new price at pickup. Price down: the system asks the owner for a refund of the difference. No money moves without the owner's yes.
- **Returned items get a trip back.** It is a new shipment with its own code, from the pickup branch to the sending branch, and it is free. Why a new shipment: batches, drivers, scans, tracking and pick up all work with no special rules, and the money of the first trip does not change. The old stickers still work. The sender gets one message with the new code.
- **A return of an item on the way waits until it arrives.** Then the trip back starts by itself, and the receiver gets no "ready" message.
- **A trip back is not counted** as a new item (home page, workers report, customer counts, loyalty). A trip back cannot be returned again or cancelled.
- **Money out:** branches write down costs and cash taken to the bank. Always for today. Nothing is deleted: a wrong line is "removed" with a reason and stays in the list. It does not change the daily money check. The money check only shows how much cash went out that day.
- **Report "Branch money left"** = money taken in, minus costs, minus money to the bank, for the picked days.
- **Profit report** warns when a batch that left has no airline cost.
- **New-items sound** works on every page, for workers of a branch. It asks the server every 30 seconds with a very small call.
- **Pick up reminder:** off until the owner sets the days, because each message costs money. One message for each item, only from 8:00 to 20:00 at the pickup branch.
- **Daily summary on Telegram:** off until the owner turns it on. It is free. It uses the same Telegram as the phone alerts.

## Backups and alerts on Telegram (23 Dec 2026)
- The owner asked for backups and alert reports on Telegram, and for a password on the backup files.
- **Password:** `BACKUP_PASSWORD` in `.env` locks every backup file (gpg, AES-256). No password = files stay open, as before.
- **"Backup worked" message and the backup file:** on at first (the owner asked for them). The file is sent only when it is locked, to one person only, and only the database (photos are too big). Telegram's limit for a bot is 50 MB.
- **Money given back, big discounts, locked accounts:** also sent to Telegram, on at first. Other Watchdog alerts stay in the app only, so the phone is not flooded.

## Customer website (22 Dec 2026)
- The owner picked the "City to city" look: warm yellow, drawings of the cities and people, long Home page. It is only for the public pages. The staff screens do not change.
- Pages: Home, Track, How it works, Branches, What you can't send, About us, Help and contact. No public prices (Q121).
- Everything comes from the system: name, logo, slogan and color (Settings > Branding), branches and cities (Places), the list of forbidden items, the most a box can weigh and the days to pick up (Settings > Rules), and the message texts. "Tracking" or "Public branch list" OFF hides those links and buttons.
- The tracking example on Home has the word "Example". It uses the names of two real branches, not a real customer.
- "What people say" shows only real customer words from Settings. There are no more example reviews.
- Seven cities have their own drawing. A new city gets a general drawing, so nothing breaks.

## Bug hunt fixes (22 Dec 2026)

The owner said: "Fix all 10."

- **Second backup copy:** old copies there are removed only on a day when the backup itself worked. If backups stop, the last good copies stay.
- **Cancel a paid item while "Refunds and returns" is off:** the refund question is still made and waits. The alert says to turn the feature on to answer. Why: the money must not be forgotten.
- **Numbers with a comma:** "1,000" is 1000 and "12,5" is 12.5, in every box for money or weight. A number that is not clear is not saved. Before, it was saved as 0 or empty.
- **Change all prices:** also makes a Watchdog alert. Rounding never turns the change around: if a lower price would be rounded up, the price stays the same.
- **Daily summary:** if nobody got it (Telegram down), the next run tries again. If one of several people got it, it is not sent again.
- **"Not picked up" question:** closes by itself when the item is picked up or goes back.
- **New-items sound:** also checks while the worker looks at another tab. These checks do not count as work, so the auto logout and "Online now" stay the same. After the auto logout there is no sound.
- **A country that is turned off** does not show on the public pages.
- **An item that must go back to the sender:** branches cannot take payment for it. Why: after it is returned, nobody can ask for a refund.

## Deep bug hunt fixes (23 Dec 2026)

The owner said: "Deep bug hunting and fix. No room for mistake."

- **Pickup in another country after a refund:** the pickup branch cannot take money that is not the money of its country (the rule of 16 Dec). The screen says which branch must take the payment first. Before, Mogadishu could take birr.
- **Money check and money given back:** a line can be a minus number (a refund). The manager types it with a minus, and the screen says so. Before, a minus could not be typed, so the day always showed a false "money difference".
- **Price changed while the new item form was open:** the form sends the total that the worker sees. If the server's total is not the same, nothing is saved and no money is taken. The form loads the new price, and the worker saves again.
- **A trip back that the sender does not pick up:** the owner's question says it is a trip back. The answer is only "Keep it at the branch" (a trip back cannot be returned again). The branch calls the sender.
- **Sticker date:** uses the calendar from Settings (Ethiopian or Gregorian), like the receipt.
- **Receipt of a free item or a trip back:** says "Nothing to pay". Before, it said "NOT PAID".
- **Tracking page of a cancelled item (or one returned before the flight):** shows the sender's branch, because the item is there. Before, it showed the pickup branch in the other city.
- **Pick up page:** a 6-number code or a scanned link opens the item by itself, like a 5-number code.
- **Scan "given to airline" at the same moment as cancel or "take out of batch":** the two now wait for each other, so only one wins. Before, both could win: a cancelled item with a box "with the airline".
- **A "Return it?" question that still waits when the item is cancelled or picked up:** the system closes it with a note. Before, it waited for ever.
- **A zero byte in any text box** (a bad scanner can type one): it is taken out. Before, the save gave "Something went wrong".
- **Home page, "saved by me today":** does not count cancelled items, like the other numbers.

## Security hunt 3 (23 Dec 2026)

- **Logo and login picture:** only a picture uploaded in Settings. A link to another website is refused. Before, any link was saved, and that website was loaded on the login page, the customer pages and every receipt.
- **Twilio Auth Token:** it is never sent to the browser again, also not the one from the .env file. The screen says "A token is saved". Leave the box empty to keep it, or type a new one.
- **"Send again" for messages:** the same message goes out 4 times in one hour at most. One worker can press "Send again" 30 times in one hour at most. Before, there was no limit (each message costs money).
- **Page after login:** only a page of our own system. Before, a made-up login link could send the worker to another website right after login.
- **First super admin password:** on a real web address the setup refuses the example password `change-me-now` and passwords under 10 letters. This computer and the office network are not checked.
- **"Forgot password":** the SMS is sent after the answer, so the answer takes the same time for a phone with an account and a phone without one.
- **SVG logo:** the whole file is checked for scripts. Before, only the first 200,000 letters were.
- **A new password** also stops a half-done login with the old password (one that waits for the app code).
- **Safety headers:** forms can only send to our own site, and old plugins are not allowed.

## UI and UX fixes (24 Dec 2026)

- **Lists on a phone:** nothing in a card is cut with "..." any more. Long text (route, reason, what was done) uses the full width. In the code: `wide: true` on the column.
- **Search box on a phone:** it has its own line when there are buttons next to it. The "Columns" menu and the alerts stay inside the screen.
- **Messages after a save or an error:** they show at the top. At the bottom they covered the Save button.
- **Wide tables on a phone** (Reports, Messages): a line says "Slide to see more", because scroll bars are hidden. Prices show one block for each category.
- **Windows with typed text:** a click outside does not close them. The X and Cancel still close them. An empty window closes with a click outside, like before.
- **New shipment, half filled:** leaving the page asks first (menu, Back button, search, keyboard). Closing the tab: the browser asks. "Log out" and the auto logout never ask.
- **Esc and Back:** they close only the top window. Back closes the side panel first, and only then leaves the page.
- **A list that cannot load:** says "This did not load", with "Try again". Before, gray bars stayed for ever. No internet: "No connection. Check your internet, then try again."
- **Side menu:** moves by itself to the page you are on.
- **Keyboard:** Tab goes to a row of a list, and Enter opens it.
- **Easy words:** "1 box" and "2 boxes" (in the code: `many()`), never "box(es)". The Activity Log shows easy names, also for old lines (`src/lib/activity-names.ts`; a new action needs a name there). The red button says "Cancel shipment". Devices show as "Chrome on Android".
- **Wrong address:** a page in easy words, with a button to the home page.

### Second round (24 Dec 2026)

- **Typed text is not lost:** Prices, Money check and Settings ask "Leave without saving?" (another page, another tab, another route or day, Back). In the code: `useLeaveGuard`. In a window, Esc and Back do not close it when text is typed. Only X and Cancel do. A part that saves at once has `data-now`, and a search or filter has `data-search`: these never ask.
- **Shipments list:** the search, filters, sort and page are in the address. Back and a refresh bring the same list again. The menu link gives the clean list.
- **Back on a phone:** closes any window and the menu first, then leaves the page. All windows share one step in the browser history (`layers.tsx`). A step that is left over is jumped over, so one press is enough.
- **A form error:** the wrong box gets a red line and the cursor. The server sends the name of the box (`field`), and the box has `data-field="name"`. A new box in a window needs it too.
- **Enter** in a text box presses the main button of a window. Never a red button.
- **Every form window has a "Cancel" button** (`cancel` on `Modal`).
- **Tables on a tablet:** "Slide to see more" shows on every table that is wider than the screen.
- **Shipment window on a phone:** Receipt, Stickers and Take payment show. The other buttons are behind "More".
- **Easy words:** the Activity Log shows what changed in words (`activity-values.ts`). Message notes too (`message-note.ts`). Days look like "24 Dec 2026" everywhere on the screen (`dayText`). Excel files keep 2026-12-24, so they can be sorted.
- **Browser tab:** each page has its own name (`layout.tsx` in the folder of the page).

### Third round (24 Dec 2026)

- **Address of a list:** the search, filters, sort, page and open tab are in the address on every list, not only on Shipments. Back and a refresh bring the same screen. The menu link gives the clean one. In the code: `useAddress` and `useAddressSearch` (`src/lib/address.ts`). A new list or a page with tabs must use them, not `useState`.
- **Old rows while new ones load:** they go pale and "Loading..." shows. If the new rows cannot load, the old ones go away and "This did not load" shows, so nobody thinks they are the answer. In the code: `useList` and `OldRows`.
- **Next page:** the list goes up to its first row.
- **"To date" before "From date":** a red line says so. Reports changes the two dates by itself, so there is no red line there.
- **New shipment:** the wrong box gets the cursor, a red line, and the text under it. The server names the box (`fail(400, text, "sender.phone")`).
- **Resend:** a second press while the message is sent does nothing (`useResend`). Each message costs money.
- **A window is open:** the page behind it does not move (`useStillPage`).
- **Very small phones and big letters:** buttons go to a new line. They are never cut.

### Fourth round (24 Dec 2026): all screen sizes

- **A list is a table or cards:** the room for the list decides, not the screen. Next to the side menu a small laptop has no more room than a tablet. Before, the last columns (also the status) were outside the screen. In the code: `DataList` uses container sizes (`@min-[920px]`, or `@min-[640px]` for 6 columns or fewer). A class inside a column must use the same sizes, not `md:`.
- **Cards can sort and pick all:** "Sort by" and "Pick all" are above the cards.
- **Phone on its side:** a menu or box is never taller than the screen; it scrolls. Windows have a lower top and bottom. In the code: the `short:` class (screens up to 480 px high).
- **Buttons:** they have a smallest height, not a fixed one, so two lines of text fit.
- **Printing a page without a print area** (Reports, a list) prints that page without the menu. Before, the paper was empty.
- **Receipt and stickers on a phone:** the picture of the paper is made smaller to fit. The print is not changed.

### Fifth round (25 Dec 2026): full jobs, from start to end

- **Scan:** scans wait in a line and are sent one after the other. A fast scanner loses nothing. The "ignore for 3 seconds" rule is only for the camera. A scan that got no answer (no internet) keeps its code and has "Try again".
- **A name that came from a phone number** goes away when the phone is changed. A name typed by the worker stays.
- **Save waits for photos:** every form with a photo uses `usePhotoGoing` for its button and `photoGoing()` before it saves. Use both in new forms.
- **A discount bigger than the price** is stopped. Before, the shipment became free.
- **Pick up:** Back closes the item, not the page. The gray button says what is missing. An item that cannot be given shows no steps.
- **Search (Ctrl K):** Enter waits for the answer. "Nothing found" is only for a search that worked.
- **New branch:** the city is not picked by itself, because it cannot be changed later.
- **A list from the server** that is on a page that does not exist goes to the last page.

### Sixth round (25 Dec 2026): bad internet, two people, new company, few rights

- **Save pressed again after the internet stopped** never saves two times. The form sends a key (`useFormKey` with `api(..., { once })`), and the route has `once: true` (`src/lib/once.ts`, table `SavedForm`, kept 2 days). Every new form that makes something new must use it. Money out has its own key.
- **Two people change one shipment:** the screen sends only what was changed, and what it saw before (`seen`). If a coworker changed the same thing, the save stops, and the typed text stays.
- **The login ended while something is typed:** the person logs in again in a small window, and the form stays. Nothing typed: the login page opens as before.
- **Auto logout** asks one minute before. Work in one tab keeps the other tabs logged in.
- **Tracking** takes the code as people type it ("add 53833", "ADD53833", the box code). `parseScan` reads all of them.
- **Tracking turned off:** messages lose the sentence with the link, and the QR codes hold only the code. Our scanner reads both.
- **Links to other pages:** ask `useCanOpen` first, so no link opens "You are not allowed" or "turned off".
- **First steps** show on Home until the first shipment is saved. If something is missing in a form, use `AddFirst`.
- **A link that looks like a button** is `LinkButton`. Never put a `Button` inside a link: it needs the Tab key two times.
- **Date boxes** are `DateBox`. Browsers only know the normal calendar, so the Ethiopian day stands under the box.
- **Reports:** a list that shows how things are now has `noDates`. Excel has real dates, and all columns fit on the paper. Excel does not know the Ethiopian calendar, so there the dates are text.
- **PDF letters:** Amharic and Arabic have their own fonts (`assets/fonts`). Letters of other alphabets show as "?".
- **Very big letters:** test with the font size of the browser, not with a style on the page. Only the real setting also changes the layout.

## Speed hunt (25 Dec 2026)

Checked on a test copy with about 100,000 items, 370,000 messages and 20,000 batches (`scripts/perf`).

- **Search in a list whose rows have an item** (refunds, damage): find the items first, then the rows (`rowsWithItem`). Messages: find the messages first, then sort. Over 2,000 matches, the slow way is used, so the answer is always right.
- **Customers of one branch:** the items are read one time (`src/modules/customers/in-branch.ts`). The rule must stay the same as `customerScope`.
- **The bell** stops counting at 100 (it shows "99+"). It is asked every 30 seconds on every open screen.
- **Message job:** sends 5 at a time and starts no new ones after 40 seconds. The next minute goes on. So a slow Twilio does not hold up the other background jobs.
- **Old logins** are deleted 7 days after the auto logout time. If auto logout is off, they are deleted after 30 days (a login never works longer than that).
- **A box above a list that loads by itself** (Batches, Messages): the list waits for it, so the page does not jump.

## Security hunt 4 (25 Dec 2026)

- **Guesses at the same moment:** a limit must be checked in the same step as the count, not only at the start. Login: `countWrong` counts and locks in one step, and `finishLogin` looks at the lock again. Tracking codes: `oneAtATime`. Password codes by SMS: the worker's row is locked first.
- **"Change my password"** counts wrong tries like the login page. 5 wrong tries lock the account.
- **Easy passwords** (123456, password, the own phone number...) are refused where a new password is set (`password-rules.ts`). Old passwords still work.
- **A login ends after 30 days**, also when it is used every day (`SESSION_DAYS`).
- **IPv6:** the limits count the first half of the address (`placeOf`). One home has all addresses of that half.
- **Labels on the map** are plain text. Leaflet reads a normal text as HTML, so never give it a name directly.
- **Safety header (CSP):** made in `csp.ts`, set in `proxy.ts`. Pages load scripts and send data only to our own site. A new outside service (another map, a payment page) must be added there. Never put this header in `next.config.ts`: it replaces the stronger one of the uploaded files.
- **Photos:** 200 for each worker in one hour at most.
- **Docker:** the app runs as the user `node`, not as root. `docker/start.sh` gives this user the photos and the settings key at each start.
- **Login page on a slow phone:** the button waits until the page is ready (`usePageReady`), and the phone and password boxes keep their own text (no `value`). Else the typed text is lost.
- **All other pages on a slow phone:** what people type or scan before the page is ready is typed again when it is ready (`src/lib/typed-early.ts`). Before, the first code was lost.
- **Search:** numbers inside a name or an item code are not a phone (`searchDigits`).

## Speed hunt 2 (25 Dec 2026)

- **Passwords:** `@node-rs/bcrypt` checks them next to the app, not inside it. So many logins at once do not stop everybody. The saved passwords stay the same (`bcryptjs` is still used to fill a new database).
- **Big PDF and Excel files:** made a few rows at a time, with a short rest between (`breathe` in `src/lib/lines.ts`). Use it in any long job inside the app.
- **Jobs that send messages** (retry and reminders) use `inLines`: 5 at a time, no new ones after 40 seconds.
- **Quick search by a full code** looks only at the codes. If no item has this code, it looks at the names too.
- **Pages ask for their data early:** the page from the server already tells the browser what each `useSWR` will ask (`askEarly` in `src/components/load-problem.tsx`). This works by itself for every new page. The address must be the same on the server and in the browser. Else it is asked two times. Safari gets no early hint: it does not use the early answer and asks again.

## Speed hunt 3 (25 Dec 2026)

- **QR codes on receipts and stickers** are drawn as SVG (`src/lib/qr.ts`), not as PNG pictures. A test reads them like a scanner does.
- **A link in each row of a list** has `prefetch={false}`. Else each row asks the server for a page that mostly nobody opens. The menu links keep their prefetch: it makes the menu fast.
- **Database settings:** `random_page_cost` 1.1 with `work_mem` 16 MB was tried with the big test copy. It was not faster, so the normal settings stay.

## Telegram in Settings (25 Dec 2026)

- **The owner wants to fill in the Telegram bot in the system**, not in the `.env` file. New tab: Settings > Telegram. Only the super admin sees it, like the Twilio keys.
- **The token** is locked in the database, never sent to the browser and never in the activity log. The `.env` values are used only when nothing is saved in Settings.
- **"Find who wrote to the bot"** asks Telegram who wrote to the bot in the last 24 hours, so nobody has to look for a chat number. Anyone can write to a bot, so the super admin picks the names.
- **When the database is down**, the app uses the last bot it knows. The most important alert must still arrive.
- **The backup file** never goes to a group by itself. It goes to the first person, or to the person who was picked.

## Night bug hunt (25/26 Dec 2026)

The person asked to fix every bug found, also when something then works a little differently. The bugs were found by reading the code and with a random test (10 workers do random work at once, then all items and money are checked).

- **Money given back:** the branch that took the money gets the alert "Give money back", with the amount. The branch that asked is told which branch gives it. Paid in two ways: each part goes back the way it came, the newest first (`giveMoneyBack`).
- **Money check:** one worker with too much and one with too little is a difference too, also when the branch total is right (`differences`).
- **Before money is saved,** the item is locked and the amount is worked out again (`lockDue`). An answer to a refund counts only for the amount that was on the screen.
- **Lock order:** first the batch, then the items (by id), then the questions about an item. In another order, two workers at the same moment wait for each other and one sees "Something went wrong".
- **A free item** (total 0) is always "paid".
- **New receiver phone** before the item leaves: the new phone gets the "saved" message (it costs one more message). "Send again" goes to the phone that is on the item now.
- **Password codes** are sent one time only. The message job never sends them again.
- **Driver turned off, moved, or no driver any more:** he comes off the trips that are not finished, and the branch gets an alert to pick a new driver (`freeLostTrips`).
- **Airline cost** always has a money type of the sending country.
- **"Not picked up" while "Refunds and returns" is off:** the question is made and waits, like a refund after a cancel.
- **Phone alerts (Telegram)** remember the open problems in the database (`_openProblems`). So "fixed now" also comes after a restart, a problem that comes back is told again (at most one message in 30 minutes), and an alert that Telegram did not take is tried again at the next check.
- **Pick up:** another person = the ID card must be checked again.
- **Windows that change something send only what was changed there** (flight details, prices). Else an old open window wipes the work of a coworker.
- **Small choices of a worker** are saved with `savePrefs`, which puts them together in the database. Never write all of `prefs`.
- **Item codes in a search box** work without the dash and with the box number (`codeSearch`).

## Quick button in the money check (26 Dec 2026)

- **"Same as should be"** fills in the amount for one bank transfer line. The manager looks at the bank account or the payment photos first. It shows only when the box is empty, so it never changes an amount that is typed.
- **Cash has no button** and there is no button that fills everything. Why: people could press it without counting, and then missing money is not found.

## Fewer clicks, part 2 (26 Dec 2026)

- **Pick up:** after "Done", the scan box is open again at once, with a green line for the item that was given out. No "Next pick up" button any more.
- **"Save and print"** is only on computers. On phones and tablets the print page is a new tab, and the browser stops a tab that opens after a wait.
- **"Given to airline"** asks the flight number in the same window when it is missing. The number and the step are saved together. If a coworker typed another number first, nothing is written over it.
- **Alerts** for a refund, a return, damage or one item not picked up open the answer window (`?answer=<id>`, see `useAnswerLink`). The person still reads it and presses the answer. An old alert says "This question already has an answer".
- **"Count all"** starts with empty boxes. Why: with the old numbers filled in, people could press Save without counting. An empty box does not change.
- **Not made shorter on purpose:** the ID card check, typing the counted cash, and the "Yes" before a day is locked.

## Bug hunt, round 2 (26 Dec 2026)

- **Money is saved only when the amount on the screen is still right.** Money check: `seen`. Take payment and pick up: `expectDue`. Else the save stops and shows the new amount.
- **Receipt:** when only a part is paid, it also says "Still to pay".
- **Receipt, who pays (27 Dec 2026):** paid = "Paid by sender" or "Paid by receiver" with the amount. Not paid = "Sender pays" or "Receiver pays at pickup" with "NOT PAID". Before, a paid item could still say "Receiver pays at pickup". The kg column shows only when a box has a weight.
- **Message tried again later:** not sent any more when the item is cancelled, returned or picked up, or when a newer message of the same kind was made (`outOfDate`). The "picked up" message is always still right.
- **New pickup branch** before the item leaves: the sender and the receiver get the "saved" message again, with the new branch (it costs 2 more messages). "Send again" uses the words and the branch of now, not the old text.
- **Trips back in reports:** not counted as new items in Items, Profit and Smart reports (like Home and Workers). "Items arrived" and "Picked up" still count them, because the branch does that work.
- **Change windows** (worker, role, branch) send only what was changed (`onlyChanged`).
- **Category names:** big and small letters make no difference.

## Look and ease of use (26 Dec 2026)

- **"To do now" on Home** (`modules/dashboard/todo.ts`) shows only jobs that this person may do and that wait now. The office sees no "make a batch" or "scan in", because the branches do that. Who answers "Refunds and returns" sees the items not picked up there, not a second time.
- **Money check in "To do now":** days of the last 7 days that are not confirmed show at once. Today shows only from 16:00 (`MONEY_HOUR`), because before that more money still comes in.
- **Bar at the bottom** on phones and tablets (`bottom-bar.tsx`): Home, the first 3 pages of the list that the person may open, and Menu. A page with its own bar at the bottom (`data-own-bar`, New shipment) hides it. On a phone on its side there is no bar, because the screen is too low.
- **City buttons** in New shipment: up to 12 cities. With more, the list comes back (`MAX_CITY_BUTTONS`).
- **Each step has its own color** (`lib/status.ts`): Saved gray, In batch yellow, At airport blue, Arrived light blue, Ready green, Picked up purple. Returned is pink. Late, not picked up and cancelled are red.
- **"Today" and "Yesterday"** (`when()`) are only for lists on the screen. Prints, files and the history of an item always show the full date.
- **Late items:** the alert of a branch has the branch name in it. Who sees all branches gets one alert with all branches, and not one more for each branch.

## Phone edition (26 Dec 2026)

- **Short rows** (`short` of `DataTable`): on a phone a row has two lines. Most lists use it. When a tap opens something, the other details come after the tap. Lists where a tap opens nothing (Refunds and returns, Damage, Supplies, Money out...) keep the buttons and everything a person needs to decide in the row, and long reasons are never cut.
- **"Pick all"** on a phone shows after the first tick. The Columns button is not there for short rows, because they have no columns.
- **Call and WhatsApp** (`contact-buttons.tsx`, feature `contact_buttons`): only links (`tel:` and `wa.me`). They open on the worker's own phone and number. The system sends nothing and saves nothing.
- **App on the phone:** `/staff.webmanifest` and `/app-icon/<size>`, made from Settings > Branding. Only the staff pages and the login page name that file, so customers are not asked to install anything. Phones allow it only on a real https address. There is no offline mode on purpose: old numbers on the screen would be dangerous for money and boxes.
- **Big camera:** it fills the screen only after the camera works. When it is blocked, the page stays, to type the code. iPhones cannot shake (`shake()` in `lib/sound.ts`).
- **Menu on phones** (`phone-menu.tsx`) comes from the bottom. The menu button at the top shows only when the bar at the bottom is not there (a page with its own bar, or a phone on its side).
- **New shipment on phones:** bags, discount and note are closed until needed (`Later`). A part with something in it opens by itself.
- **Pick up, Reports, My trips:** "Done" stays at the bottom. Report lines are cards, with the totals first. The first open trip is open, the others are short.

### More phone fixes (26 Dec 2026)

- **Long text at the top of a page** is hidden on phones. Help says the same. Only text about this thing (the route of a batch, the branch of a new shipment, Home) stays: `subOnPhone` of `PageHeader`.
- **Scan on phones:** the camera button is big and first. The box for the code still has the cursor, because handheld scanners with Android type into it.
- **Pick up on phones:** two lines for each item. "Ready" is not shown there, because the list has only ready items. A late item still says "Not picked up".
- **"Someone else" picks up:** the call buttons say "Call the receiver", because they always call the receiver, not the person at the counter.
- **Item window on phones:** "More" opens one list with one button on each line. Call and WhatsApp are side by side.
- **Small words that can be tapped:** `SMALL_LINK` looks like a small button on phones. `tap` (globals.css) makes the place around a word work for a finger, and looks the same.
- **Tabs that do not fit** show an arrow at the side where more tabs are.
- **Add buttons in lists** say only "Add" on phones, so the tools stay on one line. Screen readers still hear the full name.

## Lost boxes (26 Dec 2026)

- **The customer gets the boxes that came.** A manager of the pickup branch marks a box as lost (the "Cancel shipments" right). When the other boxes are here, the item is ready. Before, an item with a lost box could not be picked up, cancelled or sent back.
- **The owner decides the money each time.** The question waits on the Damage page as "Lost": pay the customer or no action. Like damage, the amount is only written down. Why not a normal refund: a part refund makes the item "not paid", and then pick up asks for that money again.
- **All boxes lost:** the item is closed as cancelled, and a refund of all the money waits for a yes or no.
- **A lost box that comes later** is scanned in like every box, also when the item is closed. The question closes by itself if nobody answered yet. In the code: lost = `lostAt` and no `branchInAt` (`lib/lost.ts`).

## Money check that nobody confirmed (26 Dec 2026)

- **Alert:** from 10:00 the next day (branch time), the branch gets an alert, and who sees all branches gets one alert with all these branches in it. It also goes to Telegram when "Watchdog alerts on Telegram" is on. At most one time a day, for the last 7 days (`money-check/open-days.ts`).
- **"Past checks"** shows the days with money that nobody confirmed at the top (the last 60 days). Before, a day that no one opened was in no list.
- **WhatsApp templates:** the "goes back" and "please pick up" messages have their own template too, so there are 6.

## Tests on GitHub (26 Dec 2026)

- **A pull request is tested one time.** Before, every change ran all tests twice, and a newer change did not stop the older tests. This matters when the repository is private, because GitHub then counts the minutes.
- **Three computers share the browser tests**, so the answer comes sooner.
- **Safety check in every pull request** (`safety` in `check.yml`): libraries with a known serious hole, passwords or keys in the code, and API addresses that do not say who may use them (`npm run check:routes`).

## Tidy code (26 Dec 2026)

- **No file with more than 900 lines.** The six longest files are now many small files, next to the page they belong to (`src/modules/<part>/ui/`, `src/modules/shipments/new/`, `src/modules/shipments/detail/`, `src/components/ui/`, `src/modules/help/topics-*.ts`). `@/components/ui` still gives everything, so other files did not change.
- **The compiler says when something is not used** (`noUnusedLocals`).
- **Saving an item:** the last city and bags of a worker are saved only when they change. A message without a template does not read the item again.
- **Every page is checked for screen readers**, on a computer and on a small phone: 0 problems on 26 Dec 2026.

## TIN and VAT (26 Dec 2026)

- **The owner decided:** both TIN and VAT on the receipt, VAT **on top** of the price, and the super admin sets the percent in Settings. It is also a right that can be given to a role.
- **Settings > TIN and VAT**, one box for each country: TIN number, VAT number, VAT percent and on/off. Why for each country: the tax numbers and the percent are not the same in every country. All of it is empty and off at first.
- **Which country:** the sending country of the item, also when the receiver pays in another country.
- **The right** is `tax.manage`. Only the super admin has it at first (not the owner role). It is a company-wide right, so only roles that see all branches can have it. A role with only this right sees only this tab.
- **Math:** price, minus loyalty discount, minus discount, plus VAT (2 decimals) = total. `addVat` in `src/lib/tax.ts` is used by the screen and by the server. `total` has the VAT in it, so payments, pick up, refunds and the money check work as before.
- **An item keeps its own numbers** (`tin`, `vatNo`, `vatPercent`, `vat` on `Shipment`). A change in Settings never changes an old item or receipt. A price fix uses the percent the item was saved with.
- **Form open while VAT changes:** the save stops and shows the new price, like when a price changes.
- **Two people in Settings:** only what was changed is sent, and the server puts it together (`changeSetting`).
- **Report "VAT for each month":** by the day the item was saved, always whole months, in the calendar from Settings (Ethiopian months too). Money given back is taken away from the month of the item, so an old month can get lower later. A cancelled or returned item counts only when its money was kept.
- **Profit report:** VAT is not income.
- **Not checked by us:** the right percent, and if a printed receipt is enough by law. The owner asks the accountant.

## Third night scan (26/27 Dec 2026)

All code was read again, and every fix has a test (`tests/api/fixes-night-scan-3.test.ts`). What to know for later changes:

- **A lost box that comes after the item was sent back** is scanned in at the pickup branch with its old sticker. If the other boxes are still there, it goes back with them (it joins the trip back). If they left already, the box is only saved as found, and the message says to tell the manager.
- **A driver's trip does not count lost boxes.** Before, a trip with a lost box was never "Done".
- **Two managers can count the same day.** The page sends only the amounts that this person typed, and the server puts them together, one at a time (`changeDay`). Confirm stops when a counted amount is not the one on the screen.
- **A role cannot lose "Sees all branches"** while an active worker with this role has no branch. Before, that worker saw only empty pages.
- **Logos stay PNG** when they are made smaller. As a JPEG, the empty background became black.
- **Settings, message texts:** a text that is not sent stays as it is.

## Driver app, phase 1: the server (27 Dec 2026)

The owner wants a phone app for drivers (Flutter, Android first, English). It uses the same server, workers, roles, switches and settings. The answers of the owner:

- **A driver gives boxes only to an airport or a branch.** Never to a person, so no receiver name is asked. No cash, no live map (not in version 1), no GPS.
- **Two more scans:** "taken from the branch" (`BRANCH_OUT`, `Box.takenAt`) and "given to the branch" (`BRANCH_GIVEN`, `Box.givenAt`). They only show who has the box. The branch still scans every box in: only that scan makes an item ready and sends the message. The two scans are only in the app; the website for drivers did not change.
- **Work without internet** (changes "No offline mode", only for the driver app). The scan keeps the time when it was made (`Scan.at`), and `Scan.savedAt` says when it came. A time in the future, or before the batch was made, is put right. Known risk: an item that is cancelled while the driver has no internet can still be given to the airline.
- **Login one time, then a PIN in the app.** So a login of the app has no auto logout (`Session.app`). It ends after 30 days, and "log out of all devices" still works. Roles that see all branches keep the auto logout.
- **Alerts for one person** (`Alert.userId`): a driver hears about new, changed and cancelled trips. Nobody else sees them, also not the super admin. The driver from the airport hears about a trip when the batch leaves, because it shows in "My trips" only then.
- **Driver reports** (`DriverReport`): a lost box or a late trip, with 0 to 4 photos. The branch gets an alert and sees it on the page of the batch. It only informs: a manager of the pickup branch still marks a box as lost. Damage from a driver now alerts the branch too.
- **Switch "Driver app"** (needs "Drivers"). OFF: the app stops, and drivers use the website.
- **Fixed:** with "Drivers" OFF, the server still took the scans of a driver.

## Driver app, phases 2 to 6: the app (27 Dec 2026)

The app is in `mobile/driver` (Flutter). How to build it: `mobile/driver/README.md`.

- **All rules stay on the server.** The phone only checks a sticker first, so a wrong box is seen at once, also without internet: not in this trip, wrong branch, which box.
- **PIN:** 4 numbers, asked at each start and after 5 minutes away. After 5 wrong PINs the driver logs in with the password again. The PIN locks the app on the phone; it is not sent to the server.
- **Not sent yet:** a scan or a form is written on the phone first, then sent. It is deleted from the phone only when the server answered. A "no" from the server is shown until the driver reads it. Each driver on a shared phone has an own list.
- **It sends only while the app is open.** Android stops hidden apps on many cheap phones, so we do not promise more.
- **Phone alerts** go through Firebase (free, from Google), because Android has no other way to wake a closed app. The key is in Settings > Driver phone alerts (super admin, locked). Without it, alerts come while the app is open.
- **Web address:** put in when the app file is made, or typed by the driver one time. Only https.
- **Old phones:** Android 7 and newer. The app brings the certificates of Let's Encrypt along, because Android 7.0 does not have them.
- **Signing key:** never in the repository. If it is lost, no update can be put over the old app.

## Developer docs (27 Dec 2026)

The owner wants the next engineer to be ready to take over the project.

- **A docs website in the code folder** (`developer-docs`). Each developer starts it on their own computer: `npm run docs`. Nobody else sees it, and it is not on the server.
- **For whom:** a person who knows coding, but not CargoMS. Every feature has a page. Money, scanning, login and messages are explained step by step.
- **Real code is taken from the files** when the website starts, and the lists (API, tables, rights...) are made from the code. So they are never old.
- **GitHub checks it** in every pull request (`docs.yml`). Red: a page names something that is gone. Yellow: something new has no words yet. A person still has to change the texts.
- **Pictures** show only made-up data. No passwords and no keys are in the docs.
- **Own libraries:** the app and the server never get the libraries of the docs.

## All countries (27 Dec 2026)

The owner asked why the list of countries was short (13 countries), and chose: all countries, and a button to change a country.

- **The list** is in `src/lib/countries.ts` (242 countries and areas). It only fills in the form. The super admin can change every value before saving. The 13 old ones kept their values.
- **Phone length:** some countries have more than one (Germany: 10 to 11). `Country.phoneLength` is then the smallest and `phoneLengthMax` the biggest. Empty = one length only, as before. The lengths are for mobile phones, because the messages go to mobiles.
- **The first 0** is taken away, but not in the countries where it is a real part of the number (`KEEPS_ZERO` in `src/lib/phone.ts`, for example Ivory Coast and Italy).
- **One time zone for each country.** A big country gets its main one. If the branch is in another part, change it.
- **Change a country:** name, phone, money types and time zone. A money type that items or "money out" already use cannot be taken away, because then no branch could take or give back that money.
- **Money has 2 numbers after the dot.** Kuwait, Bahrain, Oman, Jordan, Tunisia, Libya and Iraq have 3. Prices there must be round (1.25, not 1.255).

## How long an item is late (27 Dec 2026)

- **The red label says the time:** "3 days 4 hours late · At airport" in the shipment window, and "3d 4h late" in the list, on the cards and on phones. Only workers see it, not customers.
- **Counted from the end of the normal time** of the route (3 days when the route has too little history). An item still gets the label only after 1.5 times the normal time (Settings), so the first number is never 0.
- **`Shipment.normalEndAt`** is saved one time, by the late check (every 15 minutes). So the number does not jump when the normal time of a route changes. Until it is saved, the label says only "Late".
- **All boxes lost:** the item is closed as cancelled, as before, but the label says "Lost".

## Given to airline, and the flight number (27 Dec 2026)

- **"Given to airline" asks clearly first:** it cannot be undone, customers see it, and items cannot change after it. If a driver has the trip, the window says that the button is not needed.
- **The driver can write or correct the flight number** in the app and in "My trips", together with the air waybill or alone, also without internet. The real flight is often known only at the airport.
- **The app sends the flight number only when the driver changed it.** So an old number on the phone never writes over a newer one of the manager. An empty field changes nothing.
- **Who is told:** the driver at the other airport, and the sending manager if there was another number before. Both branches see the new number on the batch.

## Item tags (27 Dec 2026)

The owner did not want the typed text of "What is inside" on the receipt. The owner asked for a list that the super admin fills, where the counter can pick more than one (a box can have many things in it), and a text field if needed.

- **A list of its own** (`ItemTag`, Settings > Item tags). It is not the price category ("Small box"), and it does not change the price. Only the super admin changes it.
- **Every box needs one or more, 10 at most.** Nothing is picked before, so nobody saves a wrong one by mistake. The text is now "More details" and can be empty.
- **Receipt:** "Item 1 - Clothes, Shoes". The owner chose the word "Item" and not "Box" for the receipt. All other pages and the stickers say "Box". The text is never on the receipt. Workers see both ("Clothes, Shoes - red shirts"), also on the item list of a batch.
- **The box keeps the names** of that moment (`Box.tagNames`), so a new name does not change old items.
- **Old boxes** have no tags: the receipt says "Item 1". They can be changed without picking one.
- **Turn off, not delete.** When all are turned off, the worker writes what is inside, as before.
- **Forbidden items** are looked for only in the text. The super admin chose the names of the list, so they give no warning.
- **First list:** Clothes, Shoes, Documents, Phones and electronics, Food, Cosmetics, Medicine, Spare parts, House things, Other. "Other" is always last.

## Holiday decorations (27 Dec 2026)

- **6 events:** Ramadan, Eid al-Fitr, Eid al-Adha, Mawlid, New Year (1 January) and Ethiopian New Year. One at a time.
- **Only the super admin** can turn them on or off (Settings > Decorations). A last day can be set. After it, the decoration turns off by itself.
- **They show** in the top bar, on Home, on the login page and on the public website. Receipts and stickers do not change.
- **Light:** small SVG drawings made on the server. Nothing moves, and nothing is sent when it is off.

## New look for the customer website (27 Dec 2026)
- The owner wanted a new look: **bright yellow and black, with red as the accent color**. It replaces the "City to city" look of 22 Dec. It is on all public pages. The staff screens do not change.
- **The idea:** an airport. The top shows a cargo plane from above, with boxes going in. Each city is a yellow airport sign with its 3 letters. The old drawings of cities and people are gone.
- **The 2 colors are a setting** (`website`), only for the public website. The brand color (Settings > Branding) is only for the staff pages now. The text on a color is black or white, the one that is easier to read.
- **The super admin changes the landing page** on the screen "Landing page": the 2 colors, all texts of Home, the big picture at the top, the questions and the words of customers. Only the super admin, not the owner. Branches, cities and tracking always come from the system.
- **Parts can be hidden, moved and added** (a title, a text and a picture). It is not a free drag-and-drop builder: that is easy to break on phones. There is always a way back: the last version, or the first design.
- **Customers see a change only after "Publish".** Until then it is a draft. The system warns about colors that are hard to read, but does not stop the person.

## Deep bug hunt (27 Dec 2026)

All code was read again: server, pages, public website, driver app, scripts. Fixed:

- **Air waybill: only what is new is sent** ("My trips" and the driver app). Before, a driver who only added a photo sent the old number too. So a number that the branch had put right was written over with the old one. Now a photo alone is enough when the number is there already.
- **Windows files** (`start.bat`, `stop.bat`, `update.bat`): they work also when the folder is inside Ubuntu (WSL). They say "updated" or "stopped" only when it is true. Before, `update.bat` always said "CargoMS is updated.", also without internet.
- **Backup message on Telegram:** if one person blocked the bot, the others got the same message again and again. Now one time.
- **Two SMS for one message:** if Twilio tells us the same failure two times at the same moment, the customer could get two SMS. This is very rare (we saw it in the code, not in real use). Now it cannot happen.
- **Days when the clocks change:** Ethiopia, Somalia and Kenya never change the clock. In other countries (Egypt, Europe), the first or last hour of such a day was counted on the wrong day in reports and money pages. `localDayStart` in `src/lib/dates.ts` is now the only place that knows when a day starts. The end of a day is the start of the next one, never "24 hours later".
- **Activity log:** the reports of drivers could not be picked in the filter.
- **Strange addresses:** the same word two times in the address broke the small sum on the tracking page, and the step after login. An unknown sort like `constructor` gave "Something went wrong". Now they work or say what is wrong.

## Bug hunt, part 2 (27 Dec 2026)

- **Profit per route counts only money that was kept** for returned and cancelled items, and for items with a refund. Before, a returned item that nobody paid stayed as income with its full price. It is now the same rule as in "VAT for each month".
- **A trip back is not a new item.** When its pickup branch or phone is changed, only the person who gets the item back hears it, with the "returned" message. Before, people got the message "your item is saved".
- **The phone that is saved already is always fine.** When the phone length of a country was changed, a wrong name on an older item could not be put right.
- **A setting saved without a change** writes nothing in the Activity Log. The database does not keep the order inside a setting, so Loyalty always looked changed.
- **A price category that was just turned off:** the open "New shipment" form loads its list again. The box gets the first category, and the worker checks the price. Before, the form still showed the old one, and it never worked.

## Bug hunt in the driver app, 1.1.2 (28 Dec 2026)

- **Slow internet:** scans and forms go to the server at the same time, each on its own way. Before, a slow photo held back the scans, the app said "No internet", and a box that was just added got "STOP". A form without photos goes before a form with photos.
- **"Scanning" is off:** scans that wait on the phone stay there, but waybills and reports still go.
- **Unfinished waybill form:** it keeps only what the driver changed. Before, it could write an old number over a newer number of the branch.
- **Alerts:** the message goes away after 8 seconds. Flutter keeps a message with a button for ever, so `persist: false` is needed. Two alerts together are both shown. An alert that comes while the Alerts page is open is read.
- **Broken box:** a report that was saved, but the answer got lost, is not called "not saved" any more.
- **A saved waybill** is seen at once in the app.
- **Login:** if the phone cannot keep the login, the driver sees why. If the web address sends people on to another address, the app uses the last one.
- **Company color:** black or white letters, whichever is easier to read. The same rule as on the website. On a light color, buttons use a darker one.
- **Scan page:** a trip without boxes does not say "All boxes are scanned". The screen of the phone stays on while the driver scans, for 3 minutes after the last sticker.
- **Log out:** a form that is on its way stops, and never goes with the login of the next driver.

## Update and backup buttons (28 Dec 2026)

- **The owner of the project wanted** to update the system without losing data, with a button, and to download a full backup as a zip file. Only the super admin sees and uses both.
- **One press updates the code and the database.** Order: new code, full backup, build (people still work), close, copy the database, start, test, open.
- **Going back is automatic.** The new version does not start: the old code and the old database come back. Nobody could save while it was closed, so nothing is lost.
- **The app gets no power over Docker.** It leaves a note, and a helper on the server (`update-helper.sh`) does the update. The helper knows only "check" and "update", and only takes code from GitHub.
- **No upload of an update file.** A stolen login could then put any code on the server.
- **The zip file holds the secret keys too** (the project owner decided this). So its password is a must (12 letters or more, AES-256), the login password is asked before the download, and the file is deleted from the server after 24 hours.
- **Rule for database changes:** a new version adds things. It does not delete old data in the same update.
- **A practice copy** (`restore-everything.sh --practice`) has no keys for messages, so it can never write to customers.

## Late backup and backup alerts (28 Dec 2026)

- **Only the super admin sees backup alerts** in the bell and on the Watchdog page (the project owner decided this). Old ones are hidden from the owner too. Telegram goes to everybody in the Telegram list, as before.
- **One problem, one alert.** Before, the health check and the phone alerts both made the backup alert and "Many errors in the system". Now only the phone alerts do. A backup alert stays one alert until the backup works again.
- **Not too early.** A backup problem must be there for 30 minutes while the computer is on. After a sleep it counts from the start.
- **The backup looks at the clock every minute.** Before, it slept for 24 hours, and that stops counting while a computer sleeps. Starting the backup box does not make an extra backup any more when the last good one is newer than 24 hours.
- **A failed backup is tried again** after 10 minutes, then every 6 hours. When the computer starts, the backup waits up to 10 minutes for the database. Before, one failed try meant no backup until the next day.
- **`bash update.sh` never reads the keyboard.** By hand in a terminal it hung at "Testing the new version", also when the new version was good. The button was fine. The update test now runs it in a real terminal too.
- **Going back after a power cut tries 3 times** to start the boxes. When the power went out while Docker was making a box again, the first start failed, and the system stayed closed.

## Emails for the team (28 Dec 2026)

- **Who gets what** (the project owner decided this): the super admin gets only backup, system and new version emails. The owner gets reports, refunds and money problems, but nothing about the backup or the system. A branch manager gets the morning report and the money check of the own branch. The accountant gets the monthly report and has no login. Counter workers and drivers get nothing. Emails to customers: maybe later.
- **The email account is typed on the Settings page,** not in a file. There is no domain name yet, so it starts with Gmail and can be changed later without new code.
- **Only the super admin sees the email account.** The password is locked in the database, like the Twilio and Telegram keys. A new address or server needs the password again, so a saved password never goes to another company.
- **Emails wait in a list** (table `EmailLog`). They are not lost without internet, and nothing goes out twice. A wrong password stops all sending for 15 minutes, so Gmail does not lock the account.
- **A report follows the rights of the person.** A branch manager may not download reports, so the email has the tables but no files.
- **The computer can be off at 7:00.** Then the report comes later, but not when it is too old to be useful.
- **Problems by email repeat one time a day,** not every 6 hours like on Telegram.

## A better look for the emails (28 Dec 2026)

- **What needs you comes first,** in red: questions, late items, items not picked up, damage. Then the money, a chart of 7 days, and one line for each branch. The project owner chose this.
- **Short.** The payment types are only in the Excel and PDF files. An email shows 12 lines of a list at most, so it stays small with 200 branches too. Gmail cuts an email that is bigger than 102 KB. Ours are about 10 to 20 KB.
- **Opens fast.** Nothing is loaded from the internet. The logo is a small picture inside the email, and the chart is made of table cells, not a picture.
- **Compare with before.** Each number says if it is more or less than the day, week or month before, in words and not only with a color. Less is orange. Red is only for what waits for you.
- **Two currencies are never added.** The main one is big, the others are under it.

## Saves that failed after a quiet moment (28 Dec 2026)

- **Caddy lets go of a quiet line to the app after 3 seconds.** The app hangs up after 5 to 6 seconds. When Caddy sent a save at that same moment, the person saw "The system is starting again" and nothing was saved. The test with many logins at the same moment found it. It only happens on a server with Caddy, not on `localhost:3000`.

## A better look for the customer website (29 Dec 2026)

- The project owner kept yellow and black, and wanted all public pages better. There are no real photos yet, so the plane drawing stays.
- **The top of Home helps two kinds of people:** people with a code, and people who want to send a box ("Find a branch"). The super admin can change the texts.
- **Less yellow:** only at the top and the end of a page. So the buttons are easier to see. White and gray parts take turns by themselves, also when parts are hidden, moved or added.
- **Shorter on phones.** Questions open when you press them, without JavaScript. Cities and forbidden items are small boxes. A phone shows one example message, not two.
- **Track** shows with two drawings where the code is. **Help** shows the phone number of one branch in each city, 5 at most. The dots on the map have the colors of the website.
- **Soft movement** only on buttons and cards, and not for people who turned movement off.
- **No staff login link on the website** (top, phone menu and bottom). The project owner wanted this. Staff open `/login`, or the staff app on their phone.

## Bug hunt 6 (30 Dec 2026)

- **"Nothing here" is not the same as "it did not load".** With bad internet, Prices said "First add at least 2 cities" and supplies said "The supply list is empty". The shipment board showed gray bars for ever. Now each one says "This did not load" with a "Try again" button. New pages must do the same: check that the answer came before you say that a list is empty.
- **Log out needs the internet.** Without it, the page looked logged out, but the login still worked. Now the person stays on the page and is told that they are still logged in.
- **What a person types while something is being saved stays.** This was wrong on the money check, the rules, the tax page, the logo and the website editor. The rules page also sends only the rules that changed, so two people do not wipe the work of each other.
- **An update always makes a backup first,** also when the system was stopped with `stop.bat`. It starts the database, waits for it, and only then makes the backup. Going back after a first install does not try to put back a backup that is not there.
- **A file that changes while the backup reads it is not a failed backup.** The program that packs the files (tar) only gives a warning then.
- **One report that fails does not stop the other emails.** It is skipped, and the others go out.
- **The receipt of a cancelled item says CANCELLED** and "Nothing to pay". Before, it said NOT PAID.
- **Money out: the same form sent again with another payment type, note or photo is refused** with clear words, like it already was for another amount. Before, it said "Saved", but the change was lost.
- **A backup code for the login works one time,** also when it is sent two times at the same moment.
- **Tested on special days:** New Year's Eve, 29 February, the end of a month at midnight and the Ethiopian New Year. Nothing was wrong.
- **`glob` is fixed at 15.0.20** (in `overrides` in `package.json`). Two safety holes in the older versions were made public on 31 Dec 2026. It is only used inside the Excel download. It brings a safe `minimatch` by itself, so the old `minimatch` line is gone.

## Bug hunt 7 (30 Dec 2026)

- **A failed message is tried again 3 times,** after 2, 10 and 30 minutes, as the help page says. Before, the last try never came. A wrong phone number is not tried again, and the branch is told at once.
- **Twilio can say "not delivered" before our own "sent" is saved.** Then we look 2 more times. Before, this answer was lost, and the message looked sent.
- **A Telegram group can get a new number** (Telegram does this when a small group becomes a big one). The new number comes with the answer of Telegram, and we keep it. Before, this group got no alerts any more.
- **"Find who wrote to the bot" looks at the newest 100 messages.** Before, it saw the oldest 100, so a new person was not found in a busy group.
- **A practice copy of a backup has no keys for the photos in the cloud,** so it can not write there. Photos that are only in the cloud may not show in it.
- **A full mailbox is not "too many emails for now".** The super admin now reads what is really wrong, and the email is not sent 5 more times.
- **The receipt names each way of paying once** (Paid with: Cash). Money that was given back does not count. Before, it could say "Cash, Cash".
- **The super admin cannot take the super admin role from themselves.** Another super admin can do it. Before, one wrong pick could leave the company with no super admin.
- **"Change all prices": when a price changed in the meantime, the new prices show again** and can be saved. Before, the button stayed gray.
- **"Copy from route" starts with the way back.** The same route, or a route with no prices, is refused. Before, it said "12 prices copied" and nothing changed.
- **Only the sending branch sees "Change" and "Cancel shipment".** Before, the pickup branch saw them too, and after Save the answer was "Shipment not found".
- **A long note in a report PDF goes on the next line.** Before, its end was cut off, for example in the VAT report.
- **When a coworker answered a question first, the list is loaded again** (refunds, damage, supplies). Before, the question stayed in the list and could be pressed again.
- **The refund window says when the customer already picked up the item.** The money can still go back (for example, it came late), but the owner knows it before saying yes.
- **When the owner says "Return it" for an item that nobody picked up, an open "Return" question of the same item is closed too.** Before, it waited for ever, and "Yes" gave an error.
- **How this was found:** a test where many workers did random things to the same items at the same moment (many thousand actions), and after each round money, boxes, steps, loyalty and batches were compared.
