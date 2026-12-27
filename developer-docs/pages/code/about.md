# How to read this part

These pages go through the most important code **slowly**, one step at a time. Mistakes here cost money or lose boxes.

The code on these pages is copied from the real files each time the docs are built. So it is never old. Above each piece is the name of the file. Click it to see the file on GitHub.

## Read in this order

1. [Work out a price](/code/price): small and easy
2. [Save a shipment](/code/save-shipment): the biggest one
3. [Take money](/code/take-money) and [Give money back](/code/give-money-back)
4. [Scan a box](/code/scan) and [Item is ready, batch moves on](/code/ready-and-batches)
5. [Two people at the same moment](/code/same-moment): the idea behind all of them

The others when you need them.

## Four patterns you will see everywhere

**1. Read outside, write inside.** Everything that is only read is read before the transaction. Inside it we use only `tx`. Why: a transaction holds one connection to the database. If it asks for a second one, many saves at the same moment wait for each other for ever.

**2. Only one can win.** Two clicks at the same moment must not do a thing two times. We put the old state in the `where`:

```ts
const won = await tx.shipment.updateMany({
  where: { id, status: "READY" }, // only if it is still READY
  data: { status: "PICKED_UP" },
});
if (!won.count) fail(409, "This item was just picked up by someone else.");
```

The second click finds nothing to change, because the status is different now.

**3. The screen says what it saw.** For money, the screen sends the amount that the worker sees. When the server has another amount, it stops with 409.

**4. Tell people after the save.** The log, the alerts and the messages come after the transaction. If they fail, the save still stands.
