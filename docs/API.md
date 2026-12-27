# CargoMS API

The web screens and future mobile apps use the **same API**. Everything is under `/api/v1/`.

## 1. Log in

```
POST /api/v1/auth/login
{ "phone": "0911000011", "password": "..." }
```

Answer:

```
{ "ok": true, "token": "a-long-secret-text" }
```

Send the token with every call:

```
Authorization: Bearer a-long-secret-text
```

The web screens use a cookie instead. Both work the same.
After 5 wrong passwords the account is locked. A manager or the owner can unlock it.

`GET /api/v1/auth/me` gives the user, the role, the permissions, the branch and which features are ON.

## 2. Answers and errors

- Good answer: status `200` and JSON.
- Error: status `400` (bad data), `401` (please log in), `403` (not allowed, or the feature is OFF), `404` (not found), `500` (our problem). The JSON has an `error` text in easy English. You can show it to the user as it is.

```
{ "error": "Please type the receiver's phone." }
```

## 3. Feature Switches and permissions

- Each call needs a **permission** (see the table). The owner gives permissions to roles on the Roles page.
- Many calls also need a **feature** to be ON. If the super admin turns a feature OFF, its calls answer `403` "This feature is turned off."
- Workers who are not "all branches" only see their own branch. The server does this, so the app does not need to.

## 4. Main flows

**Save an item (counter)**

1. `GET /api/v1/shipments/form-data` - branches, categories, `tags` (item tags: what is inside), payment types, rules (one call, fast).
2. `GET /api/v1/customers/lookup?phone=...` - fill the name if the customer is known. Add `&role=sender` to also get `loyalty` (count, shipment number, `ready`, `percent`). When saving, send `loyalty: { expectPercent }` with the % you showed; the server answers 409 if it changed.
3. `GET /api/v1/prices/route-prices?from=CITY_ID&to=CITY_ID` - prices for the route.
4. `POST /api/v1/shipments` - save. Body: `destBranchId, sender{phone,name}, receiver{phone,name}, boxes[{categoryId, tagIds, description, weightKg, declaredValue, photoUrl}], payer, currency, discount, discountReason, note, payment{paymentTypeId, proofUrl}`. Every box needs `tagIds[]`: 1 to 10 ids from `tags`. `description` is more details (optional). Only when `tags` is empty, `description` is needed.
5. Print: open `/print/{id}` (receipt and stickers).

**Flight batch (branch manager)**

1. `POST /api/v1/batches` with `toCityId, flightNumber, awbNumber, shipmentIds[]`. Or `allWaiting: true` to add every item that waits for this city (`GET /api/v1/batches/waiting` counts them).
2. `POST /api/v1/batches/{id}/items` with `add[]` / `remove[]`.
3. `POST /api/v1/batches/{id}/status` with `to: "AT_AIRPORT"` (only when no driver scanned the boxes).

**Driver**

1. `GET /api/v1/trips` - the driver's trips: `kind` is `OUT` (take to the airport) or `IN` (bring from the airport), with boxes scanned and the waybill.
2. `POST /api/v1/scan` with `step: "AIRPORT_OUT"` or `"AIRPORT_IN"`. A driver can only scan boxes of batches given to him. When the last box is given to the airline, the batch is "At airport" by itself.
3. `POST /api/v1/trips/{id}/waybill` with `awbNumber` and `awbPhotoUrl` (upload the photo first with `folder=proof`). It also takes `flightNumber`, alone or together with the waybill. Send it only when the driver wrote or changed it. It can change until the boxes arrive. The sending manager and the next driver get an alert when it changes.

**Driver app**

1. Log in with `app: "driver"` next to `phone` and `password` (and in `/auth/login/code`). This login has no auto logout; it still ends after 30 days. Roles that see all branches keep the auto logout. People who do not drive get `403`.
2. `GET /api/v1/auth/me` works also while the "Driver app" switch is OFF. Look at `features.driver_app`. All other calls of the app then answer `403`.
3. `GET /api/v1/trips?boxes=1` adds `boxList` to each trip: every box with `taken`, `out`, `airport`, `given`, `branchIn`, `lost`, and `oldCode` (the sticker of a trip back can have the old code). Keep it on the phone to check stickers without internet.
4. Two more scan steps, only for drivers: `BRANCH_OUT` (taken from the sending branch) and `BRANCH_GIVEN` (given to the pickup branch). They do not make an item READY. The branch still scans with `BRANCH_IN`.
5. `POST /api/v1/scan/many` with `phoneTime` (the clock of the phone now) and `scans[{id, text, step, at}]`, 100 at most. For scans made without internet. Each scan has its own answer: `{id, ok, already, message}` or `{id, ok: false, retry, error}`. `retry: true` = keep it and send it again. Sending a scan two times is safe.
6. `POST /api/v1/trips/{id}/report` with `kind` (`LOST` or `LATE`), `box` (only for `LOST`), `note` and `photos[]` (0 to 4, upload with `folder=damage`). The branch gets an alert. A broken box goes to `POST /api/v1/damage`.
7. `POST /api/v1/push/phone` with `phoneId` (the Firebase installation number of this phone). Then the phone rings also when the app is closed. It ends with the login.
8. `GET /api/v1/alerts` gives the driver's own alerts (`type: "trip"`): new, changed and cancelled trips.

Send `x-form-key` with a report, so the same report sent again is saved only once.

Managers pick the driver: `POST /api/v1/batches/{id}/driver` with `side` (`OUT` or `IN`) and `driverId`. `GET /api/v1/drivers?cityId=...` lists the drivers of a city.

**Scan**

`POST /api/v1/scan` with `text` (what the scanner read: the QR link or a code like `ADD-48213-2`) and `step` (`AIRPORT_OUT`, `AIRPORT_IN`, `BRANCH_IN`, `CHECK`, and for drivers `BRANCH_OUT`, `BRANCH_GIVEN`).
When the last box is in at the branch, the item becomes READY and the receiver gets a message.
`PUT /api/v1/scan` with `batchId` = "I finished scanning", returns missing boxes.

**Pick up**

1. `GET /api/v1/pickup?q=CODE-or-phone`
2. `POST /api/v1/shipments/{id}/pickup` with `idChecked: true, who: "receiver"` (or `"other"` with `otherName` and `approvedHow`), and `payment` if the receiver must pay.

**Change the category or weight (branch manager)**

`PATCH /api/v1/shipments/{id}` with `boxes[{id, description, declaredValue, categoryId, weightKg}]`. Send `expectTotal` (the new total you showed; the server answers 409 if it is different) and `payment{paymentTypeId, proofUrl}` if the sender must pay more. The answer has `price{oldTotal, total, took, refund}`.

**Change all prices**

`POST /api/v1/prices/change-all` with `percent, roundTo, categoryId, currency`. Without `stamp` nothing is saved: you get `count`, `examples` and a `stamp`. Send the same again with the `stamp` to save. 409 = the prices changed, check again.

**Returned items**

When the owner says yes to a return, an item at the pickup branch gets a trip back: a new shipment with `returnOfId`, its own code, and total 0. The first shipment is `RETURNED` and has `returnTrip{id, code, status}`. An item that is still on the way gets `decision: "RETURN"`, and the trip back starts when its last box is scanned in (`goesBack` in the scan answer). Old stickers work for the trip back.

**Money out**

`POST /api/v1/money-out` with `kind` (`COST` or `BANK`), `what, amount, currency, paymentTypeId, note, photoUrl, formKey`. `formKey` is any text you make once for each form: the same one is saved only once. The day is always today.

**Photos**

`POST /api/v1/uploads?folder=items` (form data, field `file`; folder is `items` or `proof`). Returns a `url` you can put in `photoUrl` / `proofUrl`.

## 5. Uploads, dates and money

- Money is sent as numbers with 2 decimals. Each shipment has one `currency`.
- Dates are sent in UTC (ISO text). The day of a branch (for money checks) uses the branch country time zone.
- Phone numbers are kept in full form, like `+251911223344`. You can send `0911223344`; the server adds the country code.

## 6. Background work

The server runs background work every minute by itself (message retries, late items, Watchdog, not picked up, health check, archive, pick up reminders, daily summary).
If you host on a service that cannot run all the time, call `GET /api/v1/cron` every 5 minutes with `Authorization: Bearer <CRON_SECRET>`.

`GET /api/health` (no login) answers `{ "ok": true }` when the system and database work. Use it for uptime monitors.

## 7. All endpoints

| Method | Path | Who can use it |
|---|---|---|
| GET | `/api/health` | none (public) |
| GET | `/api/v1/activity` | activity.view |
| GET | `/api/v1/alerts` | (logged in) |
| POST | `/api/v1/alerts` | (logged in) |
| POST | `/api/v1/alerts/{id}` | (logged in) |
| POST | `/api/v1/auth/forgot` | none (public) |
| POST | `/api/v1/auth/login` | none (public) |
| POST | `/api/v1/auth/logout` | none (public) |
| GET | `/api/v1/auth/me` | (logged in) |
| POST | `/api/v1/auth/password` | (logged in) |
| POST | `/api/v1/auth/reset` | none (public) |
| GET | `/api/v1/batches` | [batches.view, batches.manage] |
| POST | `/api/v1/batches` | batches.manage |
| GET | `/api/v1/batches/waiting` | batches.manage |
| GET | `/api/v1/batches/{id}` | [batches.view, batches.manage] |
| PATCH | `/api/v1/batches/{id}` | batches.manage |
| POST | `/api/v1/batches/{id}/driver` | batches.manage |
| POST | `/api/v1/batches/{id}/items` | batches.manage |
| GET | `/api/v1/batches/{id}/missing` | [batches.view, scan.do] |
| POST | `/api/v1/batches/{id}/status` | batches.manage |
| GET | `/api/v1/branches` | (logged in) |
| POST | `/api/v1/branches` | branches.manage |
| PATCH | `/api/v1/branches/{id}` | branches.manage |
| GET | `/api/v1/categories` | (logged in) |
| POST | `/api/v1/categories` | prices.manage |
| PATCH | `/api/v1/categories/{id}` | prices.manage |
| GET | `/api/v1/item-tags` | (logged in) |
| POST | `/api/v1/item-tags` | settings.manage, super admin only |
| PATCH | `/api/v1/item-tags/{id}` | settings.manage, super admin only |
| GET | `/api/v1/cities` | (logged in) |
| POST | `/api/v1/cities` | countries.manage |
| PATCH | `/api/v1/cities/{id}` | countries.manage |
| GET | `/api/v1/countries` | (logged in) |
| POST | `/api/v1/countries` | countries.manage |
| PATCH | `/api/v1/countries/{id}` | countries.manage |
| GET | `/api/v1/cron` | needs CRON_SECRET |
| GET | `/api/v1/customers` | customers.view |
| GET | `/api/v1/customers/lookup` | shipments.create |
| PATCH | `/api/v1/customers/{id}` | customers.edit |
| GET | `/api/v1/damage` | [damage.report, damage.decide] |
| POST | `/api/v1/damage` | [damage.report, trips.drive] |
| GET | `/api/v1/damage/item` | [damage.report, trips.drive] |
| POST | `/api/v1/damage/{id}` | damage.decide |
| GET | `/api/v1/dashboard` | (logged in) |
| GET | `/api/v1/drivers` | batches.manage |
| GET | `/api/v1/features` | features.manage |
| POST | `/api/v1/features` | features.manage |
| GET | `/api/v1/features/history` | features.manage |
| GET | `/api/v1/files/{path...}` | logged in (branding pictures: public) |
| GET | `/api/v1/incoming` | batches.view |
| GET | `/api/v1/incoming/ids` | batches.view |
| PATCH | `/api/v1/me/prefs` | (logged in) |
| GET | `/api/v1/messages` | messages.view |
| GET | `/api/v1/messages/stats` | messages.view |
| POST | `/api/v1/messages/status` | Twilio only (checked with signature) |
| POST | `/api/v1/messages/test` | settings.manage |
| POST | `/api/v1/messages/{id}/resend` | messages.resend |
| GET | `/api/v1/money-check` | [moneycheck.do, moneycheck.view] |
| PUT | `/api/v1/money-check` | moneycheck.do |
| POST | `/api/v1/money-check/confirm` | moneycheck.do |
| GET | `/api/v1/money-check/history` | [moneycheck.do, moneycheck.view] |
| GET | `/api/v1/money-out` | moneyout.view |
| POST | `/api/v1/money-out` | moneyout.add |
| POST | `/api/v1/money-out/{id}/remove` | moneyout.add |
| GET | `/api/v1/payment-types` | (logged in) |
| POST | `/api/v1/payment-types` | settings.manage |
| PATCH | `/api/v1/payment-types/{id}` | settings.manage |
| GET | `/api/v1/pickup` | pickup.do |
| GET | `/api/v1/prices` | prices.manage |
| PUT | `/api/v1/prices` | prices.manage |
| POST | `/api/v1/prices/change-all` | prices.manage |
| POST | `/api/v1/prices/copy` | prices.manage |
| GET | `/api/v1/prices/route-prices` | shipments.create |
| POST | `/api/v1/push/phone` | trips.drive (only the driver app) |
| GET | `/api/v1/reports` | reports.view |
| GET | `/api/v1/reports/smart` | reports.view |
| GET | `/api/v1/reports/{type}` | reports.view |
| GET | `/api/v1/requests` | [requests.decide, requests.ask] |
| POST | `/api/v1/requests` | requests.ask |
| POST | `/api/v1/requests/{id}` | requests.decide |
| GET | `/api/v1/roles` | [roles.manage, users.view] |
| POST | `/api/v1/roles` | roles.manage |
| DELETE | `/api/v1/roles/{id}` | roles.manage |
| PATCH | `/api/v1/roles/{id}` | roles.manage |
| POST | `/api/v1/scan` | [scan.do, trips.drive] |
| PUT | `/api/v1/scan` | scan.do |
| POST | `/api/v1/scan/many` | [scan.do, trips.drive] |
| GET | `/api/v1/search` | (logged in) |
| GET | `/api/v1/settings` | settings.manage |
| PATCH | `/api/v1/settings` | settings.manage |
| GET | `/api/v1/settings/phone-alerts` | super admin only |
| PUT | `/api/v1/settings/phone-alerts` | super admin only |
| DELETE | `/api/v1/settings/phone-alerts` | super admin only |
| GET | `/api/v1/settings/public` | none (public) |
| GET | `/api/v1/settings/tax` | tax.manage |
| PUT | `/api/v1/settings/tax` | tax.manage |
| GET | `/api/v1/settings/telegram` | super admin only |
| PUT | `/api/v1/settings/telegram` | super admin only |
| DELETE | `/api/v1/settings/telegram` | super admin only |
| POST | `/api/v1/settings/telegram/chats` | super admin only |
| GET | `/api/v1/shipments` | shipments.view |
| POST | `/api/v1/shipments` | shipments.create |
| GET | `/api/v1/shipments/form-data` | shipments.create |
| GET | `/api/v1/shipments/{id}` | shipments.view |
| PATCH | `/api/v1/shipments/{id}` | shipments.edit |
| POST | `/api/v1/shipments/{id}/cancel` | shipments.cancel |
| POST | `/api/v1/shipments/{id}/pay` | payments.take |
| POST | `/api/v1/shipments/{id}/pickup` | pickup.do |
| GET | `/api/v1/trips` | trips.drive |
| POST | `/api/v1/trips/{id}/report` | trips.drive |
| POST | `/api/v1/trips/{id}/waybill` | [trips.drive, batches.manage] |
| POST | `/api/v1/uploads` | (logged in) |
| GET | `/api/v1/users` | users.view |
| POST | `/api/v1/users` | users.manage |
| GET | `/api/v1/users/{id}` | users.view |
| PATCH | `/api/v1/users/{id}` | users.manage |
| POST | `/api/v1/users/{id}/logout-all` | users.logoutAll |
| POST | `/api/v1/users/{id}/password` | users.manage |
| POST | `/api/v1/users/{id}/unlock` | users.unlock |
| GET | `/api/v1/watchdog` | watchdog.view |
