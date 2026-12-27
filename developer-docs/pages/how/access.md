# Who may do what

Four things together decide if a person may do something:

```mermaid
flowchart LR
  A{"Logged in?"} -->|yes| B{"Feature on?"}
  B -->|yes| C{"Has the right?"}
  C -->|yes| D{"Own branch,<br/>or sees all?"}
  D -->|yes| E["OK"]
  A -->|no| X["Stop"]
  B -->|no| X
  C -->|no| X
  D -->|no| X
```

`route()` checks the first three. **You must check the fourth one yourself.** Forgetting the branch is the most dangerous mistake in this system.

## Rights

A right is a short text, like `shipments.create`. All rights are in one list, in groups, in `src/lib/permissions.ts`:

```code-of
src/lib/permissions.ts from "export const PERMISSION_GROUPS" to "customers.edit"
```

See [All rights](/reference/made/permissions).

- On the server: `route({ perm: "shipments.create" }, ...)`, or `can(user, "shipments.create")` from `src/lib/auth.ts`.
- On the screen: `const { can } = useApp()`, then `can("shipments.create")`.

Hiding a button is nice for the worker. It is **not** safety. The server always checks again.

## Roles

A role is a name with a list of rights. It is a row in the table `Role`. A worker has one role.

| Ready-made role | Sees | In short |
| --- | --- | --- |
| Super admin | everything | Always has every right. The flag `isSuperAdmin` skips the list |
| Owner | all branches | Prices, reports, decisions about money |
| Branch manager | one branch | Batches, money check, discounts, cancel |
| Counter worker | one branch | Save, take money, give out |
| Driver | the own trips | `trips.drive` |

The owner can make more roles on the Roles page. So **never check the name of a role in the code.** Check a right.

### Rights that need other rights

Who may save a shipment must also see shipments. The list `NEEDS` says this. When a role gets the first right, it gets the second by itself.

```code-of
src/lib/permissions.ts # NEEDS
```

### Rights for the whole company

Some rights change the whole company, like prices. Only a role that sees all branches can have them. A role for one branch never gets them, also when they are in the list by mistake:

```code-of
src/lib/permissions.ts # COMPANY_PERMS, usablePermissions
```

## Branches

The person has `allBranches` (true or false) and `branchId`. Three helpers keep people in their own branch:

```code-of
src/lib/auth.ts # branchScope, canSeeBranch
src/modules/shipments/service.ts # shipmentScope
```

- **In a list:** put the scope in the `where`. Then the database never gives rows of other branches.

  ```ts
  db.batch.findMany({ where: { ...branchScope(user) } });
  ```

- **For one thing:** load it, then check `canSeeBranch(user, row.branchId)`. When not: `fail(404, ...)` or `fail(403, ...)`.

An item belongs to **two** branches: the one that sends it and the one that gives it out. Both may see it. That is why shipments have their own scope.

## The person in the code

`getCurrentUser()` gives a `CurrentUser`. In a route you get it as `user`.

```code-of
src/lib/auth.ts # CurrentUser
```

::: warning The person is kept for 4 seconds
To be fast, a login is kept in memory for 4 seconds. When you change a worker or a role, call `forgetSessions(userId)`. Then the change works at once.
:::

## Who may change whom

A worker can only change people whose role is not stronger than their own. A worker can only give rights that they have themselves. The rules are in `src/modules/workers/service.ts` and in `canGiveAll`. See [Workers](/features/workers).

## Pages

The menu (`src/components/nav.ts`) knows the right and the feature of each page. The same list decides if a page may open and if a link to it is shown: `src/components/can-open.ts`. Use `useCanOpen()` before you show a link to another page.
