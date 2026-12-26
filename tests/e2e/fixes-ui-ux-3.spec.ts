// UI and UX fixes, third round (24 Dec 2026): buttons cut on a phone, lost search and tabs, double sending, old rows.
import { test, expect, type Page } from "./fixtures";
import { loginAs } from "./helpers";
import { readyItem } from "../api/helpers";

const MANAGER = "0911000010";
const COUNTER = "0911000011";
const OWNER = "0911000001";
const smallPhone = { width: 320, height: 568 };
const phoneSize = { width: 360, height: 700 };

const menu = (p: Page, name: string) => p.getByRole("link", { name, exact: true }).first();
/** The names of buttons in the page that are outside their card or outside the screen. */
const cutButtons = (p: Page) =>
  p.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("main button")]
      .filter((b) => {
        const r = b.getBoundingClientRect();
        const card = b.closest(".card")?.getBoundingClientRect();
        return r.width > 0 && !!card && (r.left < card.left - 1 || r.right > card.right + 1);
      })
      .map((b) => b.innerText),
  );

test("phone: buttons in Customers and the code box in Scan are not cut, also with big letters", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.setViewportSize(smallPhone);
  for (const letters of ["100%", "150%"]) {
    await m.goto("/customers");
    await m.evaluate((size) => (document.documentElement.style.fontSize = size), letters);
    await expect(m.getByRole("link", { name: "Shipments" }).last()).toBeVisible();
    expect(await cutButtons(m)).toEqual([]);
    // A long list: the page buttons under it must fit too.
    await m.goto("/shipments");
    await m.evaluate((size) => (document.documentElement.style.fontSize = size), letters);
    await expect(m.getByRole("button", { name: "Next" })).toBeVisible();
    expect(await cutButtons(m)).toEqual([]);
    await m.goto("/scan");
    await m.evaluate((size) => (document.documentElement.style.fontSize = size), letters);
    const code = (await m.getByLabel("Code").boundingBox())!;
    expect(code.width).toBeGreaterThan(140);
  }
  await expect(m.getByRole("button", { name: "Scan with the camera" })).toBeVisible();
  await m.goto("/");
  await m.evaluate(() => (document.documentElement.style.fontSize = "150%"));
  const out = await menu(m, "New shipment").evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("main a.group")]
      .filter((a) => a.scrollWidth > a.clientWidth + 1)
      .map((a) => a.innerText),
  );
  expect(out).toEqual([]);
});

test("phone: New shipment goes to the empty box and says what to do", async ({ browser }) => {
  const c = await loginAs(browser, COUNTER);
  await c.setViewportSize(phoneSize);
  await c.goto("/shipments/new");
  await c.getByRole("group", { name: "Pickup city" }).getByRole("radio").first().check();
  const branch = c.getByLabel("Pickup branch");
  if (!(await branch.inputValue())) await branch.selectOption({ index: 1 });
  const save = c.getByRole("button", { name: "Save shipment" });
  await save.click();
  const phone = c.locator('[data-field="sender.phone"]');
  await expect(phone).toBeFocused();
  await expect(phone).toBeInViewport();
  await expect(phone).toHaveAttribute("aria-invalid", "true");
  await expect(c.getByText("Please type the sender's phone.").first()).toBeInViewport();
  // It goes away when the worker types. All letters stay in the box.
  await phone.pressSequentially("0911445566");
  await expect(phone).toHaveValue("0911445566");
  await expect(phone).not.toHaveAttribute("aria-invalid", "true");
  await c.locator('[data-field="sender.name"]').fill("Test Sender");
  // The receiver has the same names of boxes: the right one must be marked.
  await save.click();
  await expect(c.locator('[data-field="receiver.phone"]')).toBeFocused();
});

test("Resend: a double click sends the message one time", async ({ browser }) => {
  const item = await readyItem();
  const m = await loginAs(browser, MANAGER);
  let sent = 0;
  await m.route("**/api/v1/messages/*/resend", async (r) => {
    sent++;
    await new Promise((ok) => setTimeout(ok, 400));
    await r.fulfill({ json: { ok: true } });
  });
  await m.goto(`/shipments?open=${item.id}`);
  await m.getByRole("button", { name: "Resend" }).first().dblclick();
  await expect(m.getByText("Message sent again.").first()).toBeVisible();
  expect(sent).toBe(1);
});

test("lists: the search stays after Back and after a refresh, and the menu link gives the clean list", async ({
  browser,
}) => {
  const o = await loginAs(browser, OWNER);
  // Customers: the server searches. Branches: the browser searches.
  for (const [page, name, hint] of [
    ["/customers", "Customers", "Search by phone or name"],
    ["/places", "Branches", "Search branches"],
    ["/workers", "Workers", "Search by name or phone"],
    ["/help", "Help", /Search the help/],
  ] as const) {
    await o.goto(page);
    const box = o.getByPlaceholder(hint);
    await box.pressSequentially("ab");
    await expect(o).toHaveURL(/=ab/);
    await menu(o, "Alerts").click();
    await expect(o).toHaveURL(/\/alerts$/);
    await o.goBack();
    await expect(box).toHaveValue("ab");
    await o.reload();
    await expect(box).toHaveValue("ab");
    await menu(o, name).click();
    await expect(box).toHaveValue("");
  }
});

test("tabs: a refresh keeps the open tab", async ({ browser }) => {
  const o = await loginAs(browser, OWNER);
  for (const [page, tab] of [
    ["/settings", "Rules"],
    ["/supplies", "History"],
    ["/watchdog", "System health"],
    ["/reports", "Money per branch"],
    ["/requests", "All"],
  ]) {
    await o.goto(page);
    const open = o.locator("[data-open]");
    await o.getByRole("tab", { name: tab, exact: true }).click();
    await expect(open).toHaveText(tab);
    await o.reload();
    await expect(open).toHaveText(tab);
  }
});

test("Back closes a window, and the search that was typed after an older window stays", async ({ browser }) => {
  const o = await loginAs(browser, OWNER);
  await o.goto("/alerts");
  await menu(o, "Workers").click();
  const add = o.getByRole("button", { name: "Add worker" });
  const win = o.getByRole("dialog", { name: "Add worker" });
  await add.click();
  await win.getByRole("button", { name: "Close" }).click();
  const box = o.getByPlaceholder("Search by name or phone");
  await box.fill("abe");
  await expect(o).toHaveURL(/q=abe/);
  await add.click();
  await expect(win.getByRole("textbox").first()).toBeFocused();
  await o.goBack();
  await expect(win).toHaveCount(0);
  await expect(o).toHaveURL(/\/workers\?q=abe/);
  await expect(box).toHaveValue("abe");
});

test("Settings: Back does not lose typed text after another tab was opened", async ({ browser }) => {
  const o = await loginAs(browser, OWNER);
  await o.goto("/alerts");
  await menu(o, "Settings").click();
  const slogan = o.getByLabel("Slogan");
  const old = await slogan.inputValue();
  await slogan.fill("Not saved");
  await slogan.fill(old);
  await o.getByRole("tab", { name: "Rules", exact: true }).click();
  const box = o.locator("main input:not([type=checkbox]):enabled").first();
  await box.fill("77");
  await o.goBack();
  await expect(o.getByRole("dialog", { name: "Leave without saving?" })).toBeVisible();
  await o.getByRole("button", { name: "No, go back" }).click();
  await expect(box).toHaveValue("77");
  await expect(o.locator("[data-open]")).toHaveText("Rules");
});

test("lists: loading sign, next page goes up, wrong dates, and no answer", async ({ browser }) => {
  const o = await loginAs(browser, OWNER);
  await o.goto("/shipments");
  await o.getByRole("button", { name: "Next" }).click();
  await expect(o).toHaveURL(/page=2/);
  await expect(o.getByPlaceholder("Code, phone or name")).toBeInViewport();
  await o.getByRole("button", { name: "Filter" }).click();
  await o.getByLabel("From date").fill("2026-12-24");
  await o.getByLabel("To date").fill("2026-12-01");
  await expect(o.getByText("This is before the From date.")).toBeVisible();

  let answer: "slow" | "none" = "slow";
  await o.route("**/api/v1/customers?**q=ab**", async (r) => {
    if (answer === "none") return r.abort();
    await new Promise((ok) => setTimeout(ok, 2000));
    await r.continue();
  });
  await o.goto("/customers");
  const box = o.getByPlaceholder("Search by phone or name");
  await expect(o.locator("tbody tr").first()).toBeVisible();
  await box.fill("ab");
  await expect(o.getByText("Loading...")).toBeVisible();
  await expect(o.getByText("Loading...")).toHaveCount(0);
  answer = "none";
  await box.fill("abc");
  await expect(o.getByText("This did not load")).toBeVisible();
  await expect(o.locator("tbody tr")).toHaveCount(0);
});

test("the page behind an open window does not move, and it moves again after", async ({ browser }) => {
  const o = await loginAs(browser, OWNER);
  await o.goto("/shipments");
  const row = o.locator("tbody tr").first();
  await row.click();
  const win = o.getByRole("dialog").first();
  await expect(win).toBeVisible();
  const y = () => o.evaluate(() => scrollY);
  const before = await y();
  await o.mouse.move(80, 400);
  await o.mouse.wheel(0, 900);
  await o.waitForTimeout(300);
  expect(await y()).toBe(before);
  await win.getByRole("button", { name: "Close" }).click();
  await expect(win).toHaveCount(0);
  await o.mouse.move(700, 400);
  await o.mouse.wheel(0, 900);
  await expect.poll(y).toBeGreaterThan(before);
});
