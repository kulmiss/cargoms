# Add a right (permission)

A right is a small text like `moneyout.add`. A role is a list of rights. Everything starts in one file: `src/lib/permissions.ts`.

## Steps

**1. Add it to the list.** `PERMISSION_GROUPS` in `src/lib/permissions.ts`:

```ts
{ key: "found.add", label: "Add things to Lost and found" },
```

It now shows on the Roles page, with this label.

**2. Does it need another right?** Then add it to `NEEDS`. The Roles page ticks both.

```ts
"found.add": ["found.view"],
```

**3. Is it for the whole company?** A right that changes something for **every** branch goes in `COMPANY_PERMS`. A role that sees only one branch can never have it.

**4. Who has it from the start?** Add it to the lists for the ready roles in the same file (`COUNTER`, `MANAGER`, `DRIVER`...).

**5. Give it to the roles that exist already.** This step is often forgotten.

::: warning The ready roles are only written one time
`prisma/seed.ts` makes the ready roles when they do not exist. After that, only the super admin role gets new rights by itself. The owner may have changed the other roles, so we do not touch them.
:::

So put the new right in a database change ([Change the database](/how-to/change-the-database)). This is how we did it before:

```code-of
prisma/migrations/20261219090000_loyalty/migration.sql from "UPDATE" to "WHERE"
```

**6. Check it on the server:** `route({ perm: "found.add" }, ...)`.

**7. Hide it on the screen:** `can("found.add") && <Button>...</Button>`. This is only for the eyes. The server check in step 6 is the real one.

**8. Test it.** One person with the right, one without. The demo accounts are in `tests/api/helpers.ts`.

## Two rules that work by themselves

- Nobody can give a right that they do not have.
- A change of a role works within a few seconds. No new login is needed.

More: [Who may do what](/how/access). All rights: [the list](/reference/made/permissions).
