// UI and UX fixes, fourth round (24 Dec 2026): every page on every screen size, from a very small phone to a laptop.
import { test, expect, type Page } from "./fixtures";
import type { Locator } from "@playwright/test";
import { loginAs } from "./helpers";
import { readyItem } from "../api/helpers";

const MANAGER = "0911000010";
const COUNTER = "0911000011";
const OWNER = "0911000001";
const tiny = { width: 280, height: 653 };
const smallPhone = { width: 320, height: 568 };
const phoneOnItsSide = { width: 667, height: 375 };
const tablet = { width: 768, height: 1024 };
const smallLaptop = { width: 1024, height: 768 };

const card = (p: Page) => p.locator("main div[tabindex='0']").first();
const noSideways = (p: Page) =>
  expect.poll(() => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
/** The whole thing is inside the screen. */
async function inside(p: Page, l: Locator) {
  const { width, height } = p.viewportSize()!;
  await expect
    .poll(async () => {
      const b = await l.boundingBox();
      return !!b && b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1;
    })
    .toBe(true);
}

test("tablet and small laptop: a list with many columns shows cards, and nothing is outside", async ({ browser }) => {
  const o = await loginAs(browser, OWNER);
  for (const size of [tablet, smallLaptop]) {
    await o.setViewportSize(size);
    for (const [url, label] of [
      ["/shipments", "Route:"],
      ["/messages", "Via:"],
      ["/places", "City:"],
    ]) {
      await o.goto(url);
      await expect(o.getByText(label).filter({ visible: true }).first()).toBeVisible();
      await expect(o.getByTestId("slide-hint").filter({ visible: true })).toHaveCount(0);
      await noSideways(o);
    }
  }
  // A normal computer still has the table.
  await o.setViewportSize({ width: 1366, height: 768 });
  await o.goto("/shipments");
  await expect(o.locator("main table tbody tr").first()).toBeVisible();
});

test("phone: sort a list and pick all rows", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.setViewportSize(smallPhone);
  await m.goto("/shipments");
  await expect(card(m)).toBeVisible();
  const sort = m.getByLabel("Sort by").filter({ visible: true });
  await sort.selectOption({ label: "Total" });
  await expect(m.getByRole("button", { name: "Now up. Change to down" })).toBeVisible();
  await m.getByRole("button", { name: "Now up. Change to down" }).click();
  await expect(m.getByRole("button", { name: "Now down. Change to up" })).toBeVisible();
  await sort.selectOption({ label: "No sorting" });
  await expect(m.getByRole("button", { name: /Change to (up|down)/ })).toHaveCount(0);
  // On a phone "pick all" comes after the first tick, so it takes no line in the list before that.
  const all = m.getByLabel("Pick all rows on this page").filter({ visible: true });
  await expect(all).toHaveCount(0);
  await m.getByLabel("Pick this row").filter({ visible: true }).first().check();
  await expect(m.getByText("1 picked")).toBeVisible();
  await all.check();
  await expect(m.getByText(/([2-9]|\d\d) picked/)).toBeVisible();
});

test("phone on its side: menus, alerts and windows fit the screen", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.setViewportSize(phoneOnItsSide);
  await m.goto("/shipments");
  await expect(card(m)).toBeVisible();
  await m.getByRole("button", { name: "Columns" }).click();
  const menu = m.locator("[data-menu]").filter({ hasText: "Show these columns" });
  await inside(m, menu);
  await menu.getByText("Show all").scrollIntoViewIfNeeded();
  await inside(m, menu.getByText("Show all"));
  await m.keyboard.press("Escape");
  await m
    .getByRole("button", { name: /alerts/i })
    .first()
    .click();
  await inside(m, m.getByText("See all alerts"));
  await m.keyboard.press("Escape");
  // The shipment window: one line of buttons, the rest behind More.
  await card(m).click();
  const win = m.getByRole("dialog");
  await expect(win.getByRole("button", { name: "More" })).toBeVisible();
});

test("small laptop: the boxes in New shipment are wide enough", async ({ browser }) => {
  const c = await loginAs(browser, COUNTER);
  await c.setViewportSize(smallLaptop);
  await c.goto("/shipments/new");
  for (const box of [c.getByPlaceholder(/What is inside/).first(), c.getByLabel("Weight in kg").first()]) {
    await expect(box).toBeVisible();
    expect((await box.boundingBox())!.width).toBeGreaterThan(140);
  }
});

test("very small phone: no page is wider than the screen", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.setViewportSize(tiny);
  for (const url of ["/shipments", "/shipments/new", "/batches", "/incoming", "/supplies", "/customers"]) {
    await m.goto(url);
    await expect(m.locator("main h1")).toBeVisible();
    await noSideways(m);
  }
});

test("print: the paper fits a small phone, and Reports does not print an empty page", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.setViewportSize(smallPhone);
  const item = await readyItem();
  for (const size of ["label", "a4"]) {
    await m.goto(`/print/${item.id}?size=${size}`);
    await expect(m.locator(".print-area")).toBeVisible();
    await noSideways(m);
  }
  await m.goto("/reports");
  await m.emulateMedia({ media: "print" });
  await expect(m.getByRole("heading", { name: "Reports", exact: true })).toBeVisible();
  await expect(m.locator("header")).toBeHidden();
});

// Before, the line "Slide to see more" went away at the end, and the list jumped up under the finger. In Firefox and
// Safari a press on the last button of a row then missed it.
test("a wide table does not jump when you slide it to the end", async ({ browser }) => {
  const o = await loginAs(browser, OWNER);
  await o.goto("/customers");
  await o.addStyleTag({ content: "main table { min-width: 1600px }" });
  const row = o.locator("main table tbody tr").first();
  const hint = o.getByTestId("slide-hint");
  await expect(hint).toBeVisible();
  const before = (await row.boundingBox())!.y;
  await o.locator("main table").evaluate((t) => (t.parentElement!.scrollLeft = 9999));
  await expect(hint).toBeHidden();
  expect((await row.boundingBox())!.y).toBe(before);
});
