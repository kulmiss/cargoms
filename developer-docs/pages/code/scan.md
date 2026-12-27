# Scan a box

Files: `src/modules/scan/parse.ts` and `oneScan` in `src/modules/scan/service.ts`.

```mermaid
flowchart TB
  A["Text from the scanner"] --> B["parseScan: which item, which box?"]
  B --> C["Load the item"]
  C --> D{"Returned?"}
  D -->|yes| E["Use its trip back"]
  D -->|no| F
  E --> F{"May this person<br/>do this step?"}
  F -->|no| X["STOP, with the reason"]
  F -->|yes| G["Fill the time of the box,<br/>only if it is empty"]
  G --> H{"Was it empty?"}
  H -->|no| I["You scanned this box before"]
  H -->|yes| J["Save the scan, write the log"]
  J --> K["Is the item ready?<br/>Move the batch"]
```

## 1. Read the text

```code-of
src/modules/scan/parse.ts # parseScan
```

It reads a QR link, a code, and a code typed in a hurry.

## 2. Old stickers of returned items

A returned item goes home as a new item. But the box still has the **old** sticker. So when the item is `RETURNED`, we look for its trip back and go on with that one. See [The trip back](/code/trip-back).

## 3. May this person do it?

Two kinds of people scan:

- `worker`: has `scan.do`. Must be at the right branch.
- a driver: `driverOut` or `driverIn` is true only when the batch belongs to this driver.

Each "no" has its own text. The worker stands there with a box in the hand and must know what to do.

## 4. Fill the time, one time only

```code-of
src/modules/scan/service.ts from "already = await db.$transaction(async (tx) => {" to "return !won.count;"
```

This is the step "given to the airline". It is the hard one, because at the same moment a manager can cancel the item. So:

1. Lock the item.
2. Look at it again. Is it still in the batch?
3. Fill `airportOutAt`, only where it is empty.

Before we did this, a cancelled item could fly away.

The other steps use only the third part (`updateMany` with "is empty"). That is enough for them.

## 5. After a scan at the branch

```code-of
src/modules/scan/service.ts from "if (step === \"BRANCH_IN\") {" to "if (sh.batchId) await refreshBatch(sh.batchId);"
```

- A box that was lost is found: `lostBoxFound`.
- `checkReady`: are all boxes here? Then the receiver gets a message.
- `refreshBatch`: move the batch.

Next page: [Item is ready, batch moves on](/code/ready-and-batches).

## Scans that come late

The driver app sends scans that were made without internet. They have a time (`at`). `realTime` puts a wrong clock right: not in the future, and not before the batch was made. `Scan.at` is when it was made, `Scan.savedAt` is when it came.

A scan can come after the branch already scanned the box in. Then it still counts for the driver (`driverIsLate`), and nothing else changes.

`/scan/many` takes up to 100 scans and answers each one alone. One bad scan does not stop the others.
