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
- No cash control / daily close for now.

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
- Q13: No claims record for lost/damaged items.
- Q14: Someone else may collect only if receiver approves (SMS reply or call); ID checked only.
- Rule: Very easy English everywhere, in chat and in the system (buttons, SMS, help).
- Q15: Worker only checks the ID. Nothing about the ID is recorded.
- Q16: No signature at pickup; worker presses Done.
- Q17: Owner sets in settings the number of days before an item counts as not picked up.
- Q18: No exchange rates; each country's money shown alone.
- Q19: Receiver-pays shipments priced in the pickup country's money.
- Q20: Branch manager sees today's branch income on home page.
- Q21: Not sure about tax; start with simple receipt, add TIN/VAT later.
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
- Q46: Same price for all customers; no special customer prices.
- Q47: Workers can search shipments by phone number or code.
- Q48: Workers can log in any time.
- Q49: Daily backup of all data.
- Q50: Reports export to Excel and PDF.
- Q51: Sender gets printed receipt and message.
- Q52: Receiver message shows only code and branch, not sender name.
- Q53: Sender gets a message when the item is picked up (3rd message).
- Q54: Owner sees all branches; branch staff see only their own branch.
- Q55: Receiving branch sees a list of items on the way to them.
- Q56: Account locks after 5 wrong passwords; manager unlocks.
- Q57: Workers reset their own password with an SMS code.
- Q58: Owner can switch in settings between normal and Ethiopian calendar dates.
- Q59: Each country uses its own time zone.
- Q60: No in-app help guide; owner trains workers.
- Q61: Sender and receiver phones both required.
- Q62: Phone numbers checked by country format.
- Q63: One destination city per batch.
- Q64: Item photo optional when saving.
- Q65: Items left behind by airline handled by hand; no special step.
- Q66: After arrival scan, system lists items missing from the batch.
- Q67: No item size field; only weight and category.
- Q68: Use the name CargoMS for now; changeable on branding page.
- Q69: Start empty, no sample data.
- Q70: Owner has an existing GitHub repo (name pending).
