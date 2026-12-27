# Change the database

The tables are in `prisma/schema.prisma`. You change this file, and Prisma writes the SQL. The SQL file is called a **migration**.

## Steps

**1. Change `prisma/schema.prisma`.** Write a comment when the name does not say it all.

**2. Make the migration** on your computer:

```sh
npm run db:dev -- --name found_things
```

It makes a new folder in `prisma/migrations`, runs it on your database, and makes the types new.

**3. Read the SQL.** Always. Prisma does not know your data. Look for `DROP` and for `NOT NULL` without a first value.

**4. Fill old rows** if needed. Write an `UPDATE` at the end of the same file. Example: [new rights for the roles that exist](/how-to/add-a-right).

**5. Try it with data.** An empty database accepts everything. Use the demo data:

```sh
npm run demo:reset
```

**6. Add demo data** for the new table in `prisma/seed-demo.ts`.

**7. Commit both:** the schema and the new folder.

## What happens on the server

`docker/start.sh` runs `npx prisma migrate deploy` each time the app starts. Only new migrations run. You do nothing by hand. `update.sh` makes a backup before it.

## Rules

::: danger Never change a migration that is on `main`
It already ran on the server. Prisma sees that the file is different and stops. Make a new migration that puts it right.
:::

- **Never delete a column in one step.** First stop using it, and put that on the server. Delete it in a later change. Then you can go back if something is wrong.
- **A new column** in a table with rows needs a first value, or must be allowed to be empty.
- **Money** is `Decimal`, never `Float`.
- **An index** for each column you search or sort in a big table. See [Speed](/how/speed).
- **A copy of a name** (like `userName` next to `userId`) is on purpose: the old line stays right when the worker changes the name.
- Do not use `npx prisma db push`. It changes the database without a migration.

More: [The database](/how/database). All tables: [the list](/reference/made/database).

## It went wrong on your computer

`npx prisma migrate status` tells you what ran. For a fresh start on **your own** computer: `npm run demo:reset`. It deletes everything in the database from `.env`.
