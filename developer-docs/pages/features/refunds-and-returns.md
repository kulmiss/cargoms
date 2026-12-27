# Refunds and returns

The branch **asks**. The owner **decides**.

| | |
| --- | --- |
| Page | `/requests` |
| Rights | `requests.ask`, `requests.decide` |
| Switch | `requests` |
| API | `GET` and `POST /requests`, `POST /requests/:id` |
| Table | `OwnerRequest` with type `REFUND`, `RETURN` or `NOT_PICKED_UP` |

<Picture src="requests.webp" text="Questions that wait for the owner." />

## Refund: the money goes back

```mermaid
flowchart LR
  A["Branch asks,<br/>or a paid item<br/>is cancelled"] --> B["Owner:<br/>yes or no"]
  B -->|yes| C["Minus rows in Payment"]
  C --> D["Alert for the branch<br/>that took the money:<br/>give it back"]
```

- Any of the two branches can ask.
- The money goes back from the branch that **took** it, in the same payment type.
- Never more than what is still paid.
- When the amount changes while the owner looks at it, the answer is stopped, and the owner sees the new amount.

## Return: the item goes back

What happens depends on where the item is:

| Where is the item | What happens after "yes" |
| --- | --- |
| Sending branch | It leaves the batch. Status `RETURNED`. The sender takes it there |
| Sending branch, but one box is with the airline | The "yes" is refused. Ask again when it arrives |
| On the way | It is marked (`decision = RETURN`). When all boxes are here, the trip back starts by itself. The receiver gets no message |
| Pickup branch (`READY`) | Status `RETURNED`, and the [trip back](/code/trip-back) starts at once |

## Rules

- One open question of each type for one item.
- Only one answer counts, also with two clicks.
- When "Refunds and returns" is off, questions are still made. They wait.
- When the item is picked up or cancelled, an open "return it?" question closes by itself.

## Files

| File | What it does |
| --- | --- |
| `src/app/api/v1/requests/route.ts` | Ask |
| `src/app/api/v1/requests/[id]/route.ts` | Answer. All cases are here |
| `src/modules/returns/service.ts` | The trip back |
| `src/modules/returns/refund-ask.ts` | The question after a cancel |
| `src/modules/returns/not-picked-up.ts` | Close questions that have no meaning any more |
