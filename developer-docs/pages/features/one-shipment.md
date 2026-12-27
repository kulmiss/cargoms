# One shipment

A panel that shows everything about one item, and all things you can do with it.

| | |
| --- | --- |
| Opens from | Any code in the system. Address: `/shipments?open=<id>` |
| Rights | `shipments.view`, and one for each button |
| API | `GET` and `PATCH /shipments/:id`, and `/cancel`, `/pay`, `/lost`, `/pickup` under it |

<Picture src="shipment.webp" text="One item: steps, people, boxes, money, history." />

## The buttons

| Button | Right | When |
| --- | --- | --- |
| Print | `shipments.view` | always |
| Change | `shipments.edit` | before the first box goes to the airline |
| Cancel | `shipments.cancel` | before the first box goes to the airline |
| Take payment | `payments.take` | not all is paid, and it is the money of this country |
| Ask for refund or return | `requests.ask` | see [Refunds and returns](/features/refunds-and-returns) |
| Report damage | `damage.report` | before pick up |
| Lost | `shipments.cancel` | box is on the way, at the pickup branch |
| Resend a message | `messages.resend` | always |

## Change an item

- Everybody with `shipments.edit` can change the receiver, the pickup branch in the same city, the note, and what is inside.
- **Category and weight change the price.** So they need `shipments.cancel`, like a manager has. The code is `src/modules/shipments/reprice.ts`.
  - Price goes **up**: the sender pays the rest now, or the receiver pays the new price at pick up.
  - Price goes **down** on a paid item: the system asks the owner for a refund of the difference.
- To change the city: cancel and save again. The prices of another route are different.
- A new receiver phone gets the "saved" message. A new branch: both people get it.

**Two workers at the same time.** The window sends only what was changed, and also what it *saw* when it opened. If a coworker changed the same thing in the meantime, the save stops and says what is different. The typed text stays.

```code-of
src/app/api/v1/shipments/[id]/route.ts # changedByOthers
```

## Cancel an item

- A reason is a must.
- The item leaves its batch. The driver is told.
- The loyalty count goes back.
- Was it paid? Then a refund question goes to the owner by itself.
- A [trip back](/code/trip-back) cannot be cancelled.

## Files

| File | What it does |
| --- | --- |
| `src/modules/shipments/detail.tsx` | The panel |
| `src/modules/shipments/detail/actions.tsx` | Windows: cancel, take payment, ask the owner |
| `src/modules/shipments/detail/edit.tsx` | The window to change |
| `src/app/api/v1/shipments/[id]/route.ts` | Show and change |
| `src/app/api/v1/shipments/[id]/cancel/route.ts` | Cancel |
| `src/app/api/v1/shipments/[id]/pay/route.ts` | Take money |
