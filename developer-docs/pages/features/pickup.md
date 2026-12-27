# Pick up

The receiver comes to the branch and takes the item.

| | |
| --- | --- |
| Page | `/pickup` (Alt + P) |
| Right | `pickup.do`. To take money also `payments.take` |
| Switch | `pickup` |
| API | `GET /pickup`, `POST /shipments/:id/pickup` |

<Picture src="pickup.webp" text="Items that wait at this branch." />

## How it works for the worker

1. Scan the sticker, or type the code, the phone or the name.
2. Check the ID card. Compare it with the name of the receiver. Tick "ID checked".
3. Somebody else picks up? Type the name, and say how the receiver agreed (SMS or call).
4. Not paid yet? Pick the payment type and take the money.
5. Press Done. The scan box opens again for the next person.

## Rules

- Only an item with the status `READY`, and only at its own pickup branch.
- **We never save anything about the ID card.** Only the name of another person who picks up.
- The branch takes only the money of its own country.
- An item that must go back to the sender cannot be given out.
- When it is done, the sender gets a message. (Not for a trip back.)

## Inside the save

```code-of
src/app/api/v1/shipments/[id]/pickup/route.ts from "await db.$transaction(async (tx) => {" to "It cannot be returned now."
```

- `lockDue` locks the item and works out the open amount again. If it is not the amount on the screen, nothing is saved.
- The `updateMany` with `status: "READY"` lets only one click win.
- Open questions about this item ("return it?") are closed.

## Files

`src/app/(app)/pickup`, `src/app/api/v1/pickup/route.ts`, `src/app/api/v1/shipments/[id]/pickup/route.ts`.
