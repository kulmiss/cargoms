# Add an API address

## 1. Make the file

The folder is the address. `/api/v1/found` is the file `route.ts` in a new folder `found` inside `src/app/api/v1`.

```ts
import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";

// The list. A branch person sees only the own branch.
export const GET = route({ perm: "found.view", feature: "found" }, async ({ user }) => {
  const rows = await db.foundThing.findMany({
    where: user.allBranches ? {} : { branchId: user.branchId ?? "__none__" },
    orderBy: { at: "desc" },
    take: 500,
  });
  return { rows };
});

const Schema = z.object({
  what: z.string().trim().min(2, "Please type what it is.").max(200, "This text is too long (200 letters max)."),
});

export const POST = route({ perm: "found.add", feature: "found", once: true }, async ({ req, user }) => {
  const d = await body(req, Schema);
  if (!user.branchId) fail(400, "You do not have a branch yet. Ask your manager to give you one.");
  const row = await db.foundThing.create({ data: { what: d.what, branchId: user.branchId!, userId: user.id } });
  await logActivity({ user, action: "found.add", entity: "found", entityId: row.id, summary: `Found: ${d.what}` });
  return { id: row.id };
});
```

This is an example. A real one that does the same work is `src/app/api/v1/money-out/route.ts`.

## 2. What `route()` does for you

You write only the work. `route()` in `src/lib/api.ts` does the rest: login, right, feature switch, two clicks, clear error texts, and time measuring. Read [One request, from click to answer](/how/request).

| Option | What it means |
| --- | --- |
| `perm: "x"` | Only people with this right. A list = one of them is enough |
| `feature: "x"` | Only when this feature is on. A list = all of them |
| `once: true` | The form key is checked, so it is never saved two times |
| `public: true` | Everybody on the internet. Think two times |

## 3. The rules

- **Check the branch.** `perm` says what a person may do, not **where**. Use `canSeeBranch(user, branchId)` from `src/lib/auth.ts`, or put the branch in `where`.
- **Check everything that comes in** with Zod and `body()`. Never trust the screen.
- **Say no with `fail()`**, with a text the worker understands: `fail(400, "Please pick a branch.", "branchId")`.
- **Say "not found" for things of another branch**, not "not allowed". Else a person learns that it exists.
- **Limit every list** (`take: 500`).
- **Change more than one row?** Use `db.$transaction`. For money and status, lock the row first: [Two people at the same moment](/code/same-moment).
- **Do not send a whole row** when the screen needs three fields. Never send a password hash or a key.

## 4. An address without a right

An address without `perm` must be in a list in `scripts/check-routes.mjs`. If it is not, GitHub stops the pull request. This is on purpose: nobody forgets a right by mistake.

```sh
npm run check:routes
```

## 5. Use it on the screen

```tsx
import type { ApiData } from "@/lib/api-types";
import type { GET as FoundGet } from "@/app/api/v1/found/route";

const { data } = useSWR<ApiData<typeof FoundGet>>("/found", fetcher);
```

The type comes from the route. When you change the answer, `npm run lint` shows every screen that must change too.

## 6. Test it

Write a test in `tests/api`: it works with the right, 403 without the right, 404 for another branch, 400 for bad input. See [Write a test](/tests/write).

Is it for the driver app? Then also add it to `docs/API.md`. The app is on phones that do not update at once, so **never remove a field** the app reads.
