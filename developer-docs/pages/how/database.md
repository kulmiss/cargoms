# The database

PostgreSQL 16. We use Prisma to talk to it. All tables are in `prisma/schema.prisma`. The list with every field is on [All database tables](/reference/made/database).

## The main tables

```mermaid
erDiagram
  Country ||--o{ City : has
  City ||--o{ Branch : has
  Branch ||--o{ User : "workers"
  Role ||--o{ User : has
  Branch ||--o{ Shipment : "sends / gives out"
  Customer ||--o{ Shipment : "sender / receiver"
  Shipment ||--o{ Box : has
  Shipment ||--o{ Payment : has
  Shipment }o--o| Batch : "flies in"
  Box ||--o{ Scan : has
  Shipment ||--o{ OwnerRequest : "refund, return"
  Shipment ||--o{ DamageReport : has
  Shipment ||--o{ MessageLog : has
```

| Group | Tables |
| --- | --- |
| Places | `Country`, `City`, `Branch` |
| People | `Role`, `User`, `Session`, `LoginTicket`, `PasswordResetCode` |
| Shipments | `Customer`, `Shipment`, `Box`, `Category`, `RoutePrice` |
| Moving | `Batch`, `Scan`, `DriverReport` |
| Money | `PaymentType`, `Payment`, `MoneyCheck`, `MoneyOut`, `OwnerRequest` |
| Problems | `DamageReport`, `Alert`, `AlertRead` |
| Supplies | `SupplyItem`, `SupplyStock`, `SupplyMove`, `SupplySend`, `SupplyAsk` |
| System | `Setting`, `FeatureSwitch`, `FeatureSwitchChange`, `ActivityLog`, `MessageLog`, `HealthCheck`, `RequestStat`, `GuessCount`, `SavedForm` |

## How we use it

**One connection for all.** Import `db` from `src/lib/db.ts`. Never make a new `PrismaClient`.

**Several changes that belong together** go in one transaction. All are saved, or none:

```ts
await db.$transaction(async (tx) => {
  await tx.payment.create({ ... });
  await tx.shipment.update({ ... });
});
```

Inside, use `tx` and never `db`. Send messages and alerts **after** the transaction, not inside.

**Two people at the same moment.** Before we change money or an item, we lock its row. Then the second person waits. The order of locks is always: **batch, then items (by id), then questions about an item**. Another order can make two saves wait for each other for ever. Read [Two people at the same moment](/code/same-moment).

**Money** is `Decimal` in the database. Use `toNum()` before you count, and `round2()` after.

**Names are copied.** A shipment keeps the names of sender and receiver as they were typed. A payment keeps the name of the worker. So old papers never change when a person gets a new name.

**Prices are copied too.** An item keeps its price, its VAT percent and its TIN. A new price never changes an old item.

**Nothing important is deleted.** Workers are turned off. Wrong costs are "removed" but stay in the list. Items are cancelled.

**The Activity Log is locked by the database itself.** A trigger stops every update and delete:

```code-of
prisma/migrations/20261213203410_init/migration.sql from "CREATE OR REPLACE FUNCTION activity_log_block_change" to "FOR EACH STATEMENT EXECUTE FUNCTION"
```

## Changes to the tables

Each change is a folder in `prisma/migrations`. The server runs new ones by itself when it starts. Never change an old one. See [Change the database](/how-to/change-the-database).

## First data and demo data

| File | What it makes |
| --- | --- |
| `prisma/seed.ts` | Roles, the first super admin, and the first settings. Runs at every start. It never changes what is already there |
| `prisma/seed-demo.ts` | Branches, workers and items with made-up names. Only for the demo and the tests |

## Look inside

```sh
npx prisma studio
```

It opens a page in your browser with all tables. Use it only on your own computer.
