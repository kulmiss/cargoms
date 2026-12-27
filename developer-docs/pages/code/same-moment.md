# Two people at the same moment

This is the hardest part of the system, and the reason for much code that looks too careful. Most bugs that we found were here.

## The problem

```mermaid
sequenceDiagram
  participant A as Worker A (cancel)
  participant D as Database
  participant B as Worker B (scan)
  A->>D: Is the item in the batch? Yes
  B->>D: Is the item in the batch? Yes
  A->>D: Cancel it
  B->>D: Box is with the airline
  Note over D: A cancelled item is flying
```

Both looked, and both were right. But when they wrote, the world was different.

## Tool 1: the old state in the `where`

For one row and one change. It is enough in most places.

```ts
const won = await db.box.updateMany({
  where: { id, branchInAt: null },
  data: { branchInAt: now },
});
const first = won.count === 1;
```

PostgreSQL changes a row for one person at a time. The second one sees the new state and changes nothing.

## Tool 2: lock, then look again

When you must read several things before you decide.

```ts
await db.$transaction(async (tx) => {
  await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ${id} FOR UPDATE`;
  const now = await tx.shipment.findUniqueOrThrow({ where: { id } }); // read AFTER the lock
  // decide and write
});
```

What you read **before** the lock can be old. Read again.

## Tool 3: a unique field

The database refuses the second one. We use it for the code of an item, for `returnOfId`, for the form key, and for the money day.

## Tool 4: a lock with a name

When there is no row to lock yet, like for a setting. See `changeSetting` in `src/lib/settings.ts`:

```code-of
src/lib/settings.ts # changeSetting
```

## Tool 5: the screen says what it saw

The first four tools are for the same second. But people also look at a screen for ten minutes. So the screen sends `seen`, `expectTotal` or `expectDue`, and the server compares.

## The order of locks

If A locks 1 and wants 2, and B locks 2 and wants 1, both wait for ever. This is a deadlock. PostgreSQL stops one of them, and a worker sees an error.

So everybody locks in the **same order**:

::: danger The order. Never change it
1. The batch
2. The items, sorted by id
3. The questions about an item (`OwnerRequest`, `DamageReport`)

Customers are saved before the transaction, sorted by phone. Supplies are sorted by id.
:::

## Inside a transaction use only `tx`

If you write `db.` inside a transaction, you ask for a second connection. When 20 workers save at once, all connections are used by the first half, and all wait for the second half. Nothing moves until the time is over.

## How to test it

Send the same request two times at once:

```ts
const [a, b] = await Promise.all([cancel(id), scan(box)]);
// exactly one of them must win
```

Good examples: `tests/api/fixes-same-moment-round28.test.ts` and `tests/api/fixes-bags-same-moment.test.ts`.

## A checklist for your code

- [ ] What if this button is pressed two times at once?
- [ ] What if a coworker changes the thing between my read and my write?
- [ ] Do I lock in the right order?
- [ ] Do I use only `tx` inside?
- [ ] Do alerts and messages come after the transaction?
