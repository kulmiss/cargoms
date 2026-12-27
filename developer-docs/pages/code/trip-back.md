# The trip back

File: `src/modules/returns/service.ts`.

## The idea

A returned item must travel home. We could teach every part of the system "and now backwards". We did not. **We make a new shipment**, from the pickup branch to the sending branch.

```mermaid
flowchart LR
  subgraph first["First item ADD-48213"]
    A["Addis"] --> B["Dire Dawa"]
  end
  subgraph back["Trip back DIR-90155"]
    C["Dire Dawa"] --> D["Addis"]
  end
  B -.->|"returnOfId"| C
```

Batches, drivers, scans, tracking and pick up all work, with no special code. The first item keeps its money and its history. Its status is `RETURNED`.

```code-of
src/modules/returns/service.ts # makeReturnTrip
```

## What to notice

- **The people change places.** The person who sent it is the receiver now.
- **It is free.** Total 0, paid. No loyalty.
- **The boxes keep their numbers.** So the old stickers still fit.
- **`returnOfId` is unique** in the database. One item can never get two trips back.
- A lost box stays lost.

## The rules for a trip back

You must think of these when you write a new feature. Check `returnOfId`:

| It cannot | Why |
| --- | --- |
| be cancelled | It must get home |
| be returned again | It would go around for ever |
| be counted as a new item | Home, reports and loyalty would be wrong |
| send "picked up" to the other person | Nobody needs it |

## When does it start?

- The item is at the pickup branch: at once, in the answer of the owner.
- The item is on the way: later, in `checkReady`, when all boxes are here.
- The item never left: no trip back. The sender takes it at the branch.
