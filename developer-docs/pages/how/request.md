# The life of one request

A person opens **Money out** and adds a cost. We follow this one click through the whole system. Every other feature works in the same way.

```mermaid
sequenceDiagram
  participant S as Screen (browser)
  participant P as proxy.ts
  participant R as route()
  participant H as Our code in route.ts
  participant D as Database
  S->>P: POST /api/v1/money-out
  P->>P: https? safety header
  P->>R: go on
  R->>R: from our own website?
  R->>D: who is this? (login)
  R->>R: feature on? right to do it?
  R->>H: call our code
  H->>H: check the form (Zod)
  H->>D: save
  H->>D: write in the Activity Log
  H-->>R: the answer
  R-->>S: JSON
  S->>S: green message, load the list again
```

## 1. The screen asks

To **read**, a screen uses `useSWR` with our `fetcher`. To **change** something, it uses `api()`. Both are in `src/lib/client.ts`.

```tsx
import type { ApiData } from "@/lib/api-types";
import type { GET as MoneyOutGet } from "@/app/api/v1/money-out/route";

const { data, mutate } = useSWR<ApiData<typeof MoneyOutGet>>("/money-out", fetcher);

try {
  await api("/money-out", { body: { kind: "COST", what: "Fuel", amount: 850 } });
  toast.ok("Saved.");
  mutate(); // load the list again
} catch (e) {
  toast.error(errorText(e));
}
```

- The path has no `/api/v1`. The helper adds it.
- **The type of the answer comes from the route file.** When you change what a route sends, the type check shows every screen that must change too. `import type` brings no server code to the browser.
- When there is a `body`, `api()` sends a POST. For another way give `method: "PATCH"`.

## 2. `route()` guards the door

Every API file uses `route()` from `src/lib/api.ts`. The first part of a route says who may use it:

```code-of
src/app/api/v1/money-out/route.ts from "export const POST" to "const b = await resolveBranch"
```

This is what `route()` does, in this order:

| Step | When it is wrong, the answer is |
| --- | --- |
| 1. Does the request come from our own website? | 403 |
| 2. Is the person logged in? (not for `public: true`) | 401 |
| 3. Driver app: is its switch on? | 403 |
| 4. Is the feature on? (`feature`) | 403 |
| 5. Does the person have one of the rights? (`perm`) | 403 |
| 6. With `once: true`: was this same form saved before? | the first answer again |
| 7. Our code runs | |

The options:

```code-of
src/lib/api.ts # Opts
```

::: warning A list of rights means "one of them"
`perm: ["scan.do", "trips.drive"]` lets a person in who has **one** of the two. Inside the route you must then check what this person may see.
:::

`npm run check:routes` fails when an API file does not say who may use it.

## 3. The form is checked

`body(req, Schema)` reads the JSON and checks it with Zod. The rules have easy messages, because the worker reads them:

```code-of
src/app/api/v1/money-out/route.ts # Schema
```

Ready-made rules for money, names and photos are in `src/lib/limits.ts`. Use them. They know the biggest number the database can keep.

For the values after `?` in the address, use `query(req)`.

## 4. Our code runs

Look at the branch first. A worker must never touch another branch.

```ts
const b = await resolveBranch(user, d.branchId); // stops when it is not the own branch
```

When a rule says no, call `fail()`:

```ts
fail(400, "Please type the amount. It must be more than 0.", "amount");
```

The third value is the name of the box in the form. The screen makes that box red and puts the cursor in it.

## 5. The answer

What our code returns is sent as JSON. When something fails, `route()` makes an easy message:

| What happened | Status | The worker reads |
| --- | --- | --- |
| `fail(...)` | your number | your text |
| The form is wrong (Zod) | 400 | the text of the rule |
| It does not exist (Prisma P2025) | 404 | "Not found. It may have been removed..." |
| It exists already (P2002) | 409 | "This already exists..." |
| A picked thing is gone (P2003) | 400 | "Something you picked does not exist any more..." |
| The database is too busy (P2024, P2028, P2034) | 503 | "The system is very busy right now. Nothing was saved..." |
| A bug | 500 | "Something went wrong. Please try again." |

Use **409** when the world changed: the price is new, a coworker was faster. The screen then loads the newest data.

A 500 is always a bug, and it is written in the log of the server. The Watchdog counts them.

## 6. The whole `route()`

```code-of
src/lib/api.ts from "export function route<T>(opts: Opts, h: (c: Ctx) => Promise<T>): Handler<T> {" to "if (out instanceof Response) {"
```

## Things to know

- **Dates and money become text in JSON.** `ApiData` knows this. A `Date` in the route is a `string` on the screen. Use `toNum()` before you count with money.
- **JSON can be 1 MB at most.** Photos use the upload, see [Photos and files](/how/files).
- **Two addresses do not use `route()`:** `/api/health` and the photos (`/api/v1/files/...`). `/api/v1/cron` checks a secret. They check by themselves.

The full list is on [All API addresses](/reference/made/api). For the types see `src/lib/api-types.ts`, for errors `src/lib/api-error.ts`.
