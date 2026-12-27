# Lost boxes

Sometimes a box never comes. Before, the whole item was stuck: it was never "ready". Now a manager of the pickup branch marks the box as lost, and the other boxes go on.

| | |
| --- | --- |
| Where | In the panel of a shipment, on the line of the box |
| Right | `shipments.cancel`, at the pickup branch |
| API | `POST /shipments/:id/lost` |
| Tables | `Box.lostAt`, `DamageReport` with `lost: true` |

## What happens

```mermaid
flowchart TB
  A["Manager marks a box as lost"] --> B["The owner is asked:<br/>pay the customer?"]
  A --> C{"Are all other<br/>boxes here?"}
  C -->|yes| D["The item is READY"]
  C -->|no| E["Wait for the others"]
  A --> F{"Are all boxes lost?"}
  F -->|yes| G["The item is cancelled.<br/>A refund of all money is asked"]
```

**The lost box comes after all?** Just scan it in. It is not lost any more. If the owner did not answer yet, the question closes by itself.

## Rules

- Only while the item is on the way (`AT_AIRPORT` or `ARRIVED`).
- Lost means: `lostAt` is filled **and** `branchInAt` is empty. Always use `isLost()` from `src/lib/lost.ts`.
- Marked by mistake? The button takes the mark away, while the item is still on the way.
- **All boxes lost:** the item is closed as `CANCELLED`, but the screens say "Lost" (`isAllLost()` in the same file).
- A lost box is not counted as missing in the batch.
- A driver can *tell* that a box is lost. Only the manager can *mark* it.

::: tip Why not a normal refund?
A part refund makes the item "not paid". Then pick up would ask for the money again. So the amount for a lost box is only written down.
:::

## Files

`src/modules/lost/service.ts`, `src/modules/lost/ui.tsx`, `src/lib/lost.ts`.
