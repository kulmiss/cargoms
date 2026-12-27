# Item is ready, batch moves on

File: `src/modules/batches/service.ts`.

## Is the item ready?

```code-of
src/modules/batches/service.ts # checkReady
```

1. Is it finished already? Then stop.
2. At least one box is here, and every box is here **or lost**.
3. Did the owner say "send it back" while it was flying? Then it does not become ready. The trip back starts, and the receiver gets no message.
4. Change the status, only if nobody else did it. When two workers scan the last two boxes at the same moment, only one wins. So only **one** message goes out.
5. Write the log and send the message.

Notice `void notifyReady(...)`. We do not wait for the message. The scanner must answer at once.

## The batch goes to the airport

A batch leaves when **all** its boxes are with the airline.

```code-of
src/modules/batches/service.ts # atAirportIfAllOut, markAtAirport
```

- `atAirportIfAllOut` is called after the last scan. It is also called when an item leaves the batch, because the rest may be complete now.
- `markAtAirport` locks the **batch first, then its items by id**. Every other place uses the same order. Never change it.
- Now the driver in the other city sees the trip and gets an alert.

## The batch arrives

```code-of
src/modules/batches/service.ts # refreshBatch
```

It looks at the items and picks the step:

| The items | The batch |
| --- | --- |
| One of them arrived | `ARRIVED` |
| All are ready, picked up or returned | `DONE` |
| None is left (all cancelled) | `DONE` |

The `where` says from which step it may move. So a slow request can never move a batch **back** from done to arrived.
