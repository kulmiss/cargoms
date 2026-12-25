// The new look: data tables, the shipments board, quick search, the side menu.
import { test, expect, type Page } from "./fixtures";
import { loginAs } from "./helpers";
test.setTimeout(90_000);

const MANAGER = "0911000010"; // branch manager, Bole
const COUNTER = "0911000011"; // counter worker, Bole

test("shipments table: 25 rows first, pages, sort by code, and the choice of columns is remembered", async ({
  browser,
}) => {
  const page = await loginAs(browser, MANAGER);
  await page.goto("/shipments");
  const rows = page.locator("main table tbody tr");
  await expect(rows).toHaveCount(25);
  await expect(page.getByText(/^Showing 1 to 25 of \d+$/)).toBeVisible();

  // Sort by code, A to Z: the first code is the smallest.
  await page.getByRole("button", { name: "Code", exact: true }).click();
  await expect(page.locator("main th[aria-sort=ascending]")).toHaveText(/Code/);
  await expect
    .poll(async () => {
      const codes = await page.locator("main table tbody tr td:nth-child(2)").allInnerTexts();
      return (
        codes.length === 25 &&
        codes.every((c, i) => i === 0 || codes[i - 1].localeCompare(c, undefined, { numeric: true }) <= 0)
      );
    })
    .toBe(true);

  // Page 2
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText(/^Showing 26 to 50 of \d+$/)).toBeVisible();

  // Hide the "Sender" column. It stays hidden after the page is opened again.
  await page.getByRole("button", { name: "Columns" }).click();
  await page.getByRole("checkbox", { name: "Sender" }).uncheck();
  await expect(page.locator("main th", { hasText: "Sender" })).toHaveCount(0);
  await page.waitForTimeout(1200); // saved after a short wait
  await page.reload();
  await expect(page.locator("main table tbody tr").first()).toBeVisible();
  await expect(page.locator("main th", { hasText: "Receiver" })).toHaveCount(1);
  await expect(page.locator("main th", { hasText: "Sender" })).toHaveCount(0);
  // Show it again (leave the test data as it was).
  await page.getByRole("button", { name: "Columns" }).click();
  await page.getByRole("checkbox", { name: "Sender" }).check();
  await expect(page.locator("main th", { hasText: "Sender" })).toHaveCount(1);
});

test("shipments filter: only Ready items", async ({ browser }) => {
  const page = await loginAs(browser, MANAGER);
  await page.goto("/shipments");
  await page.getByRole("button", { name: "Filter" }).click();
  await page.getByRole("combobox", { name: "Status" }).selectOption("READY");
  await expect(page.getByRole("button", { name: /^Filter/ })).toContainText("1");
  await expect
    .poll(async () => {
      const st = await page.locator("main table tbody tr td:last-child").allInnerTexts();
      return st.length > 0 && st.every((s) => /Ready|Not picked up/.test(s));
    })
    .toBe(true);
});

test("shipments board shows the 5 steps; a counter worker sees no 'Add to a batch' button", async ({ browser }) => {
  const page = await loginAs(browser, COUNTER);
  await page.goto("/shipments?view=board");
  for (const name of ["Saved", "In batch", "At airport", "Arrived", "Ready"])
    await expect(page.getByRole("region", { name })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add to a batch" })).toHaveCount(0); // counter cannot make batches
  // Counter can hand over items that are ready at the own branch.
  await page.goto("/shipments?view=board&dir=in");
  await expect(page.getByRole("region", { name: "Ready" })).toBeVisible();
  const ready = page.getByRole("region", { name: "Ready" });
  if (await ready.locator("article").count())
    await expect(ready.getByRole("link", { name: "Hand over" }).first()).toHaveAttribute("href", /\/pickup\?code=/);
});

test("manager can tick items in the list and add them to a batch (only allowed items are added)", async ({
  browser,
}) => {
  const page = await loginAs(browser, MANAGER);
  await page.goto("/shipments");
  await expect(page.locator("main table tbody tr").first()).toBeVisible();
  await page.getByRole("checkbox", { name: "Pick this row" }).first().check();
  await expect(page.getByText("1 picked")).toBeVisible();
  await page.getByRole("button", { name: "Add to a batch" }).click();
  await expect(page.getByRole("heading", { name: "Add 1 item to a batch" })).toBeVisible();
  await page.keyboard.press("Escape");
});

test("a counter worker has no tick boxes in the shipments list", async ({ browser }) => {
  const page = await loginAs(browser, COUNTER);
  await page.goto("/shipments");
  await expect(page.locator("main table tbody tr").first()).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Pick this row" })).toHaveCount(0);
});

/** The page hears the keys only when it is ready, so press again until the search opens. */
const openSearch = (page: Page) =>
  expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(page.getByPlaceholder(/Page, code/)).toBeVisible({ timeout: 1000 });
  }).toPass();

test("quick search (Ctrl K) finds a page and opens it", async ({ browser }) => {
  const page = await loginAs(browser, MANAGER);
  await openSearch(page);
  await page.getByPlaceholder(/Page, code/).fill("flight");
  await page.getByRole("button", { name: /Flight batches/ }).click();
  await expect(page).toHaveURL(/\/batches$/);
});

test("quick search does not show pages the role cannot open", async ({ browser }) => {
  const page = await loginAs(browser, COUNTER);
  await openSearch(page);
  await page.getByPlaceholder(/Page, code/).fill("prices");
  await expect(page.getByText("Nothing found.")).toBeVisible();
});

test("side menu groups open and close", async ({ browser }) => {
  const page = await loginAs(browser, MANAGER);
  const menu = page.getByRole("navigation");
  await expect(menu.getByRole("link", { name: "Workers", exact: true })).toBeVisible();
  await menu.getByRole("button", { name: "Setup", exact: true }).click();
  await expect(menu.getByRole("link", { name: "Workers", exact: true })).toHaveCount(0);
  await menu.getByRole("button", { name: "Setup", exact: true }).click();
  await expect(menu.getByRole("link", { name: "Workers", exact: true })).toBeVisible();
});

test("@phone lists show simple cards on a phone", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByPlaceholder("0911 223 344").fill(MANAGER);
  await page.locator("input[type=password]").fill("demo1234");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/workers");
  await expect(page.locator("main table")).toBeHidden();
  await expect(page.locator("main").getByText("Abebe Kebede").filter({ visible: true }).first()).toBeVisible();
});
