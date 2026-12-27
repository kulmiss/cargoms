# The steps of an item

This is the most important picture of the whole system. An item always has one **status**.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> SAVED: counter saves it
  SAVED --> IN_BATCH: put in a batch
  IN_BATCH --> SAVED: taken out
  IN_BATCH --> AT_AIRPORT: whole batch is with the airline
  AT_AIRPORT --> ARRIVED: first box collected
  ARRIVED --> READY: all boxes scanned in
  AT_AIRPORT --> READY: all boxes scanned in
  READY --> PICKED_UP: given to the receiver
  SAVED --> CANCELLED: cancel
  IN_BATCH --> CANCELLED: cancel
  SAVED --> RETURNED: owner says yes
  READY --> RETURNED: owner says yes
  ARRIVED --> RETURNED: owner said yes earlier, now all boxes are here
  AT_AIRPORT --> CANCELLED: all boxes lost
```

| Status | On the screen | Who makes it | Where is the item |
| --- | --- | --- | --- |
| `SAVED` | Saved | Counter worker | Sending branch |
| `IN_BATCH` | In batch | Branch manager | Sending branch |
| `AT_AIRPORT` | At airport | Driver or manager | With the airline |
| `ARRIVED` | Arrived | Driver or branch | On the way to the pickup branch |
| `READY` | Ready | The system, by itself | Pickup branch |
| `PICKED_UP` | Picked up | Counter worker | With the receiver |
| `CANCELLED` | Cancelled | Branch manager. Or the system, when all boxes are lost | Sending branch, or lost |
| `RETURNED` | Returned | Owner | Goes back, with a new item |

Names, colors and lists of statuses are in `src/lib/status.ts`. Always use that file. Do not write a color or a name of a status anywhere else.

::: tip An item waits for its batch
The driver gives the boxes to the airline one by one. The status of the items changes only when **every** box of the batch is with the airline. Then the batch and all its items go to `AT_AIRPORT` together (`markAtAirport` in `src/modules/batches/service.ts`).
:::

You may see an old status `FLYING` in some queries. It is from the first version, for old rows. Nothing makes it any more.

## Boxes have their own times

A status is for the whole item. An item can have many boxes, and each box is scanned alone. So each box keeps **times**:

| Field of `Box` | It is filled when |
| --- | --- |
| `takenAt` | the driver took the box from the branch (only the driver app) |
| `airportOutAt` | the airline got the box |
| `airportInAt` | the box was collected at the arrival airport |
| `givenAt` | the driver gave the box to the branch (only the driver app) |
| `branchInAt` | the pickup branch scanned the box in |
| `lostAt` | a manager said the box never came |

An empty time means "not yet". `takenAt` and `givenAt` only show who has the box. They never move the item.

::: tip Lost means two things together
A box is lost when `lostAt` has a time **and** `branchInAt` is empty. So a lost box that comes later is not lost any more. The one rule is `isLost` in `src/lib/lost.ts`.
:::

## When is an item ready?

When every box that is not lost has a `branchInAt`. The function `checkReady` decides this. Read it on [Item is ready, batch moves on](/code/ready-and-batches).

## The steps of a batch

```mermaid
stateDiagram-v2
  direction LR
  [*] --> AT_BRANCH: manager makes it
  AT_BRANCH --> AT_AIRPORT: last box given to the airline
  AT_AIRPORT --> ARRIVED: a box is collected or scanned in
  ARRIVED --> DONE: nothing is on the way any more
```

`DONE` shows as "At pickup branch". There was a step "Flying" in the first plan. The owner removed it, so do not add it again.

## What is not a status

These are extra marks. An item can be READY **and** late.

- **Late:** the item is slower than normal. The label says how much, like "3d 4h late". See [Watchdog](/features/watchdog).
- **Not picked up:** ready for too many days. See [Items not picked up](/features/not-picked-up).
- **Paid or not:** worked out from the payments.
- **Archived:** older than two years. See [Archive](/features/archive).
