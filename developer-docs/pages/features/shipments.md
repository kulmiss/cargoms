# Shipments list and board

| | |
| --- | --- |
| Page | `/shipments` (Alt + S) |
| Right | `shipments.view` |
| API | `GET /shipments` |

<Picture src="shipments.webp" text="The list. Tick items to put them in a flight batch together." />

## What it does

- Two tabs for a branch: items we send, and items that come to us. People who see all branches have one list.
- Search by code, phone or name. Filter by status, city, branch and day.
- Special filters: late, not picked up, not paid.
- Tick items and press "Add to a flight batch".
- A click opens the item in a panel at the side: [One shipment](/features/one-shipment).
- **Board:** one column for each step. A card has a button for the next step, if the person may do it. Cards cannot be dragged, because some steps need a scan or a check.

<Picture src="board.webp" text="The same items on the board." />

## How the code works

- The list comes page by page from the server (`useServerTable`). Filters and search are in the address, so a link opens the same view.
- `shipmentScope(user)` keeps a branch worker in the own branch.
- Search is made in steps to be fast: a full code looks only at codes. Numbers look at the phones of customers first. Other text looks at the names on the items.
- The number of boxes comes from one extra query for the whole page: `src/modules/shipments/counts.ts`.
- Old items are hidden, but the search finds them: [Archive](/features/archive).

## Files

| File | What it does |
| --- | --- |
| `src/app/(app)/shipments` | The page |
| `src/modules/shipments/board.tsx` | The board |
| `src/app/api/v1/shipments/route.ts` | The list, with all filters |
| `src/modules/shipments/find.ts` | Find items for other lists (damage, refunds) |
