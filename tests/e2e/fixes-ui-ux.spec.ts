// UI and UX fixes (24 Dec 2026): things that were cut on a phone, forms that lost their text, lists that never loaded.
import { test, expect, type Page } from "./fixtures";
import { loginAs } from "./helpers";

const MANAGER = "0911000010";
const OWNER = "0911000001";

/** Is this element fully inside the screen (left and right)? */
const inside = (page: Page, css: string) =>
  page
    .locator(css)
    .first()
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth;
    });

const phoneSize = { width: 360, height: 700 };

test("phone: menus and boxes stay on the screen, and a tap shows the route", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.setViewportSize(phoneSize);
  await m.goto("/shipments");
  // A short row: code, step, money, and who sends to who. A tap opens the item with the route.
  const row = m.getByTestId("short-row").first();
  await expect(row).toBeVisible();
  await row.click();
  await expect(m.getByText("Pickup at", { exact: true })).toBeVisible();
  await m.keyboard.press("Escape");

  // Lists without short rows still have the Columns button.
  const own = await loginAs(browser, OWNER);
  await own.setViewportSize(phoneSize);
  await own.goto("/settings?tab=payments");
  await own.getByRole("button", { name: "Columns" }).click();
  await expect(own.getByText("Show these columns")).toBeVisible();
  expect(await inside(own, "[data-menu]")).toBe(true);
  await own.keyboard.press("Escape");
  await expect(own.getByText("Show these columns")).toHaveCount(0);

  await m.getByRole("button", { name: "Alerts" }).click();
  await expect(m.getByRole("dialog", { name: "Alerts" })).toBeVisible();
  expect(await inside(m, "[role=dialog]")).toBe(true);
  await m.keyboard.press("Escape");
  await expect(m.getByRole("dialog", { name: "Alerts" })).toHaveCount(0);

  const o = await loginAs(browser, OWNER);
  await o.setViewportSize(phoneSize);
  await o.goto("/places");
  const search = o.locator("[data-search]").first();
  await expect(search).toBeVisible();
  // Filter, Sort and "Add" are on the same line. There must still be room to type.
  expect((await search.boundingBox())!.width).toBeGreaterThan(110);
  await o.goto("/prices");
  await expect(o.getByRole("textbox", { name: /, ETB$/ }).first()).toBeVisible();
  for (const b of await o.getByRole("textbox", { name: /, [A-Z]{3}$/ }).all()) {
    const r = (await b.boundingBox())!;
    expect(r.x + r.width).toBeLessThanOrEqual(phoneSize.width);
  }
});

test("phone: an error message does not cover the Save button of a window", async ({ browser }) => {
  const o = await loginAs(browser, OWNER);
  await o.setViewportSize(phoneSize);
  await o.goto("/workers");
  await o.getByRole("button", { name: "Add worker" }).click();
  const win = o.getByRole("dialog", { name: "Add worker" });
  const save = win.getByRole("button", { name: /^(Save|Add)/ }).last();
  await save.click();
  const toast = o.locator("[aria-live=polite] > div").first();
  await expect(toast).toBeVisible();
  const [t, s] = [(await toast.boundingBox())!, (await save.boundingBox())!];
  expect(t.y + t.height).toBeLessThan(s.y);
});

test("a click outside a window keeps the typed text, and closes an empty window", async ({ browser }) => {
  const o = await loginAs(browser, OWNER);
  await o.goto("/workers");
  await o.getByRole("button", { name: "Add worker" }).click();
  const win = o.getByRole("dialog", { name: "Add worker" });
  await expect(win).toBeVisible();
  await o.mouse.click(5, 400);
  await expect(win).toHaveCount(0);
  await o.getByRole("button", { name: "Add worker" }).click();
  await win.getByRole("textbox").first().fill("Abel Tesfaye");
  await o.mouse.click(5, 400);
  await expect(o.getByText("Your text is not saved yet.")).toBeVisible();
  await expect(win.getByRole("textbox").first()).toHaveValue("Abel Tesfaye");
  await win.getByRole("button", { name: "Close" }).click();
  await expect(win).toHaveCount(0);
});

test("New shipment: leaving a half-filled form asks first", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.goto("/shipments");
  await m.getByRole("link", { name: "New shipment" }).first().click();
  const name = m.getByRole("textbox", { name: "Full name" }).first();
  const ask = m.getByRole("dialog", { name: "Leave without saving?" });
  // Nothing typed: no question.
  await name.waitFor();
  await m.getByRole("link", { name: "Shipments", exact: true }).first().click();
  await expect(m).toHaveURL(/\/shipments$/);
  await m.getByRole("link", { name: "New shipment" }).first().click();
  await name.pressSequentially("Sara Bekele"); // letter by letter: the first letter must not be lost
  await expect(name).toHaveValue("Sara Bekele");
  // A link in the menu.
  await m.getByRole("link", { name: "Shipments", exact: true }).first().click();
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "No, go back" }).click();
  await expect(name).toHaveValue("Sara Bekele");
  // The Back button, two times.
  for (let i = 0; i < 2; i++) {
    await m.goBack();
    await expect(ask).toBeVisible();
    await ask.getByRole("button", { name: "No, go back" }).click();
    await expect(name).toHaveValue("Sara Bekele");
  }
  // A keyboard shortcut.
  await m.keyboard.press("Alt+h");
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "No, go back" }).click();
  await m.goBack();
  await ask.getByRole("button", { name: "Leave and lose it" }).click();
  await expect(m).toHaveURL(/\/shipments$/);
});

test("Esc and Back close only the top window, and the keyboard opens a row", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.goto("/customers");
  await m.goto("/shipments?status=SAVED");
  const row = m.locator("tbody tr").first();
  await row.focus();
  await m.keyboard.press("Enter");
  const panel = m.getByRole("dialog").first();
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Cancel shipment" }).click();
  const small = m.getByRole("dialog", { name: /^Cancel .+\?$/ });
  await expect(small).toBeVisible();
  await m.keyboard.press("Escape");
  await expect(small).toHaveCount(0);
  await expect(panel).toBeVisible();
  // Back closes the small window first, then the panel. The page stays.
  await panel.getByRole("button", { name: "Cancel shipment" }).click();
  await expect(small).toBeVisible();
  await m.goBack();
  await expect(small).toHaveCount(0);
  await expect(panel).toBeVisible();
  await m.goBack();
  await expect(m.getByRole("dialog")).toHaveCount(0);
  await expect(m).toHaveURL(/\/shipments\?status=SAVED/);
  // After the X button, one press on Back leaves the page.
  await row.click();
  await m.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(m.getByRole("dialog")).toHaveCount(0);
  await m.goBack();
  await expect(m).not.toHaveURL(/\/shipments/);
});

test("a list that cannot load says so, and Try again works", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  let bad = true;
  await m.context().route(/\/api\/v1\/shipments\?/, (r) => (bad ? r.fulfill({ status: 500, json: {} }) : r.continue()));
  await m.goto("/shipments");
  await expect(m.getByText("This did not load")).toBeVisible();
  bad = false;
  await m.getByRole("button", { name: "Try again" }).click();
  await expect(m.locator("tbody tr").first()).toBeVisible();
  await expect(m.getByText("This did not load")).toHaveCount(0);
  // No internet: easy words.
  await m.context().route(/\/api\/v1\/dashboard/, (r) => r.abort());
  await m.goto("/");
  await expect(m.getByText("No connection. Check your internet, then try again.")).toBeVisible();
});

test("no internet: the message also shows when the answer fails at once", async ({ browser }) => {
  // A phone with no internet says "no" at once, before the page is fully ready. The message was lost then.
  const m = await loginAs(browser, MANAGER);
  await m.addInitScript(() => {
    const real = window.fetch;
    window.fetch = (...a) =>
      /\/api\/v1\/shipments\?/.test(String(a[0])) ? Promise.reject(new TypeError()) : real(...a);
  });
  await m.goto("/shipments");
  await expect(m.getByText("No connection. Check your internet, then try again.")).toBeVisible();
  // The same when the person comes from another page of the app.
  await m.goto("/customers");
  await m.getByRole("link", { name: "Shipments", exact: true }).first().click();
  await expect(m).toHaveURL(/\/shipments$/);
  await expect(m.getByText("No connection. Check your internet, then try again.")).toBeVisible();
});

test("easy words: the menu shows the open page, the log has no code names, and a wrong address has a way back", async ({
  browser,
}) => {
  const o = await loginAs(browser, OWNER);
  await o.setViewportSize({ width: 1366, height: 768 });
  await o.goto("/activity");
  await expect(o.locator("aside [aria-current=page]")).toBeInViewport();
  await expect(o.locator("tbody tr").first()).toBeVisible();
  for (const t of await o.locator("tbody tr td:nth-child(2)").allTextContents())
    expect(t).not.toMatch(/[a-z]\.[a-z]|_/);
  await o.goto("/no-such-page");
  await expect(o.getByRole("heading", { name: "We cannot find this page" })).toBeVisible();
  await o.getByRole("link", { name: "Go to the home page" }).click();
  await expect(o.getByRole("heading", { name: /^Hello/ })).toBeVisible();
});
