# Write a test

**First the red test, then the fix.** A test that was never red may check nothing.

## Which kind?

| You changed | Write |
| --- | --- |
| A function that only calculates | A unit test |
| A rule, a right, money, a status | **An API test.** This is the most common one |
| A click, a window, the keyboard, a phone layout | A browser test |

## A unit test

Put it in `tests`. Example: `tests/tax.test.ts`.

```ts
import { describe, expect, it } from "vitest";
import { round2 } from "../src/lib/money";

describe("money", () => {
  it("rounds half up", () => {
    expect(round2(83.325)).toBe(83.33);
  });
});
```

Is the rule inside a big function with database calls? Take the part that calculates out into its own function. `src/modules/outside-alerts/problems.ts` is a good example.

## An API test

Put it in `tests/api`. The helpers in `tests/api/helpers.ts` do the boring work:

| Helper | What it does |
| --- | --- |
| `login(PHONES.boleManager)` | Logs in and gives a token, also with the 6-digit code |
| `call(token, "POST", "/money-out", body)` | One call. Gives `{ status, data }` |
| `mustSave(token, {...})` | Saves a shipment |
| `sendToAirport(ids)`, `scanIn(code, boxes)` | Moves it on |
| `readyItem()` | A shipment that is ready for pick up |
| `testDb` (in `tests/api/db.ts`) | Looks into the test database |

```ts
// Lost and found: only people with the right can add a thing.
import { beforeAll, describe, expect, it } from "vitest";
import { call, login, PHONES } from "./helpers";

let manager: string, driver: string;
beforeAll(async () => {
  [manager, driver] = await Promise.all([login(PHONES.boleManager), login(PHONES.boleDriver)]);
});

describe("Lost and found", () => {
  it("a manager can add a thing, a driver cannot", async () => {
    expect((await call(manager, "POST", "/found", { what: "Black bag" })).status).toBe(200);
    expect((await call(driver, "POST", "/found", { what: "Black bag" })).status).toBe(403);
  });
});
```

**Two people at the same moment:** start both calls together, and look that only one wins.

```ts
const [a, b] = await Promise.all([call(one, "POST", path, body), call(two, "POST", path, body)]);
expect([a.status, b.status].sort()).toEqual([200, 409]);
```

**A message:** start `tests/api/fake-twilio.ts` and look at what it got. Examples are in `tests/api/messages.test.ts`.

## A browser test

Put it in `tests/e2e`. Import `test` from `tests/e2e/fixtures.ts`, not from Playwright.

```ts
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";

test("the money out page opens @phone", async ({ browser }) => {
  const page = await loginAs(browser, "0911000010");
  await page.goto("/money-out");
  await expect(page.getByRole("heading", { name: "Money out" })).toBeVisible();
});
```

- `@phone` in the name = it also runs on phone and tablet sizes.
- Find things like a person does: `getByRole("button", { name: "Save" })`. Not by CSS class.
- Never wait a fixed time (`waitForTimeout`). Wait for something you can see: `await expect(...).toBeVisible()`.

## Rules for every test

- It makes its own data. It does not need another test to run first.
- It leaves settings the way they were. If you turn a feature off, turn it on again in `afterAll`.
- Use a new phone number for each customer: `randomPhone()`, `uniquePhone()`.
- The first line of the file says what it checks.
- The name of a test is a full, easy sentence.
