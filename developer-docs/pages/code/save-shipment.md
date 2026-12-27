# Save a shipment

Files: `src/app/api/v1/shipments/route.ts` and `createShipment` in `src/modules/shipments/service.ts`.

```mermaid
flowchart TB
  A["1. Branches, cities, countries: all open?"] --> B["2. Phones right for the country?"]
  B --> C["3. Prices"]
  C --> D["4. Discount and payment allowed?"]
  D --> E["5. Save the two customers"]
  E --> F["6. Transaction starts"]
  F --> G["7. Count for loyalty"]
  G --> H["8. VAT and total.<br/>Same as on the screen?"]
  H --> I["9. Make the code, save item and boxes"]
  I --> J["10. Save the payment"]
  J --> K["11. Take the bags"]
  K --> L["12. Transaction ends"]
  L --> M["13. Log, alerts, messages"]
```

## Steps 1 and 2: may this item exist?

```code-of
src/modules/shipments/service.ts from "export async function createShipment" to "We only send between cities."
```

A worker of one branch always saves for the own branch. `originBranchId` from the form counts only for people who see all branches. This is important: never believe a branch that comes from the browser.

The phone of the receiver is checked with the rule of the pickup country first, then with the rule of the sending country. Many people travel with their old number.

## Step 5: customers are saved first

```code-of
src/modules/shipments/service.ts from "// Save the two customers first" to "receiver = saved.get"
```

They are saved **before** the transaction, and always in the order of the phone. Read the comment. It is a real bug that happened: A sends to B while B sends to A. Each save held one person and waited for the other. We call this a deadlock.

## Steps 6 to 8: the total

```code-of
src/modules/shipments/service.ts from "loyalty = await countNewShipment(tx" to "Please check the new price and save again."
```

`expectTotal` is the total on the screen. When a price, the VAT or the loyalty changed while the form was open, we stop here. Nothing is saved, and no money is taken.

## Step 9: the code

```code-of
src/modules/shipments/service.ts # newCode
```

The letters of the sending city and a random number. Random, so nobody can guess the next one or see how many items we have.

## Step 10: the payment

Only for "Sender pays" and only when there is something to pay. An item with total 0 is paid at once.

## After the transaction

The route writes the Activity Log, makes alerts (for example: low bags) and puts two messages in the queue. See `src/app/api/v1/shipments/route.ts`.

## If you change something here

- A new field? Table, `src/modules/shipments/schema.ts`, `createShipment`, the form, the panel, and maybe the receipt.
- Anything with the price? The screen (`src/modules/shipments/new/use-new-shipment.ts`) must do the same math.
- Run the API tests. `tests/api/journey.test.ts` and `tests/api/money.test.ts` use this function a lot.
