# New shipment

The most used page. A counter worker saves an item while the customer waits. It must be fast.

| | |
| --- | --- |
| Page | `/shipments/new` (Alt + N) |
| Rights | `shipments.create`. Also `payments.take` (sender pays), `shipments.discount`, `loyalty.remove` |
| Switch | always on. Parts of the form have their own: `discounts`, `item_photos`, `supplies`, `printing` |
| API | `GET /shipments/form-data`, `GET /prices/route-prices`, `GET /customers/lookup`, `POST /shipments` |
| Tables | `Shipment`, `Box`, `Customer`, `Payment` |

<Picture src="new-shipment.webp" text="The form. The price on the right changes while you type." />

## How it works for the worker

1. Pick the city, then the pickup branch. The last city of this worker is picked already.
2. Type the phone of the sender. A known phone fills in the name. The loyalty star shows too.
3. Type the receiver. The people this sender sent to before are one press away.
4. Add the boxes: price category, what is inside (one or more tags from a list), more details if needed, weight if needed, value, photo.
5. Pick who pays. "Sender pays" asks for the payment type now.
6. Press Save. The code and the print buttons show.

## How the code is built

The form is big, so it is split. One hook has all numbers and actions. The parts only draw.

```mermaid
flowchart TB
  H["use-new-shipment.ts<br/>all values, live price, save()"]
  H --> P["people.tsx<br/>city, sender, receiver"]
  H --> B["boxes.tsx, box-row.tsx<br/>boxes, bags"]
  H --> M["money.tsx<br/>payer, discount, price, Save"]
  H --> S["saved.tsx<br/>code and print"]
```

All of them are in `src/modules/shipments/new`. The page itself is `src/modules/shipments/new-form.tsx`.

**The price is worked out two times.** The screen shows it at once, with the same small functions as the server (`boxPrice`, `addVat`). The server works it out again and only believes itself. The screen also sends the total it showed (`expectTotal`). When the two are different, nothing is saved, and the worker sees the new price.

Read the server part line by line: [Save a shipment](/code/save-shipment).

## Rules

- Sender and receiver phone are both a must. They are checked with the rule of the country.
- The pickup branch must be in **another city**.
- A turned-off branch, city or country takes no new items.
- "Sender pays" uses the money of the sending country. "Receiver pays" uses the money of the pickup country.
- A price must exist for the route, the category and the money type. If not, the item cannot be saved.
- Every box needs one or more **item tags** (what is inside). See [Settings](/features/settings). When the super admin turned all of them off, the worker writes it.
- A forbidden word or a heavy box gives a **warning**. It does not stop the save.
- A discount needs a reason.
- VAT comes on top, after the discounts.

## Be careful

- The names go on the item **and** on the customer. A new name later does not change old items.
- Pressing Save two times saves once. See [Never save two times](/code/save-once).
- On phones some parts are closed until needed (`Later` in `src/modules/shipments/new/parts.tsx`).
- With more than 12 cities the city buttons become a list (`MAX_CITY_BUTTONS`).

## Files

| File | What it does |
| --- | --- |
| `src/modules/shipments/new/use-new-shipment.ts` | The brain of the form |
| `src/modules/shipments/schema.ts` | The check of the form on the server (Zod) |
| `src/modules/shipments/tags.ts` | `tagsOf`: checks the item tags of each box |
| `src/modules/shipments/service.ts` | `createShipment`, `priceShipment` |
| `src/app/api/v1/shipments/route.ts` | The API: list and save |
| `src/app/api/v1/shipments/form-data/route.ts` | All the form needs, in one call |
