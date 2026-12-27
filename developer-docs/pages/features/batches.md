# Flight batches

A batch is a list of items: **one branch, one flight, one city**.

| | |
| --- | --- |
| Pages | `/batches` (Alt + B), `/batches/<id>` |
| Rights | `batches.view`, `batches.manage` |
| Switch | `batches` (needs `scan`) |
| API | `/batches`, `/batches/waiting`, `/batches/:id`, and `/items`, `/driver`, `/status`, `/missing` under it |
| Table | `Batch`. Items point to it with `Shipment.batchId` |

<Picture src="batch.webp" text="One batch: flight, drivers, items, and three dots for each box." />

## How it works

1. The page shows the items that wait, for each city. **"Make batch"** makes a batch and adds all of them.
2. The manager can add and take out items while the batch is at the branch.
3. The manager types the flight number and the airline cost, and picks the driver. If a city has one driver, he is picked by himself.
4. The driver scans the boxes at the airport. After the last box, the batch is "At airport" by itself. Without a driver, the manager presses **"Given to airline"**. A window asks first, because this cannot be undone.
5. The other city scans the boxes in. The batch moves on by itself.

The steps: [The steps of an item](/how/item-steps). The code: [Item is ready, batch moves on](/code/ready-and-batches).

## Rules

- All items go to the **same city**. The pickup branches can be different.
- The code is `B-<city>-<number>`, like `B-ADD-0001`.
- The flight number is typed by hand. There is no list of flights. A batch can be made without it.
- The driver to the airport can write or correct the flight number together with the air waybill, until the boxes arrive (`src/app/api/v1/trips/[id]/waybill/route.ts`). If there was another number, the sending manager gets an alert.
- The airline cost has a money type of the sending country. The Profit report needs it. Only the sending manager and the owner see it.
- An item with a box that is already with the airline cannot be taken out.
- When an item leaves a batch (taken out, cancelled, returned), the driver is told, and the batch is checked again: maybe all other boxes are with the airline already.
- Lock order: first the batch, then the items by id. See [Two people at the same moment](/code/same-moment).

## Files

| File | What it does |
| --- | --- |
| `src/modules/batches/service.ts` | All moves of a batch |
| `src/app/(app)/batches` | The pages |
| `src/app/api/v1/batches/route.ts` | List, and make a batch |
| `src/app/api/v1/batches/[id]/items/route.ts` | Add and take out items |
| `src/app/api/v1/batches/[id]/status/route.ts` | "Given to airline" by hand |
