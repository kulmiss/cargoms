// The second 10 changes for phones (26 Dec 2026, see "More phone fixes" in docs/DECISIONS.md).
import type { Browser, Locator, Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { login, mustSave, readyItem, PHONES } from "../api/helpers";

const phone = { width: 360, height: 740 };
const OWNER = "0911000001";
const MANAGER = "0911000010"; // Bole
const COUNTER = "0911000011"; // Bole
const DIR_COUNTER = "0911000021"; // Dire Dawa

async function onPhone(browser: Browser, who: string) {
  const p = await loginAs(browser, who);
  await p.setViewportSize(phone);
  return p;
}
const place = async (l: Locator) => {
  await expect(l).toBeVisible();
  return (await l.boundingBox())!;
};
const middle = async (l: Locator) => {
  const b = await place(l);
  return b.y + b.height / 2;
};
const fits = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test("Scan: the camera button is big and above the code box, only on phones", async ({ browser }) => {
  const p = await onPhone(browser, DIR_COUNTER);
  await p.goto("/scan");
  const button = p.getByRole("button", { name: "Scan with the camera" });
  const cam = await place(button);
  const code = await place(p.getByLabel("Code", { exact: true }));
  expect(cam.height).toBeGreaterThanOrEqual(60);
  expect(cam.width).toBeGreaterThan(280);
  expect(cam.y + cam.height).toBeLessThanOrEqual(code.y);
  await p.setViewportSize({ width: 1280, height: 800 });
  expect(Math.abs((await middle(button)) - (await middle(p.getByLabel("Code", { exact: true }))))).toBeLessThan(4);
});

test("Pick up: short rows, and a late item still says so", async ({ browser }) => {
  const s = await readyItem();
  const p = await onPhone(browser, DIR_COUNTER);
  await p.goto(`/pickup`);
  const row = p.getByRole("button", { name: /^ADD-\d+/ }).first();
  expect((await place(row)).height).toBeLessThan(76);
  await p.getByLabel("Code or phone of the receiver").fill(s.code);
  const mine = p.getByRole("button", { name: new RegExp(s.code) });
  await expect(mine).toContainText("Ready since today");
  await expect(mine).toContainText("1 box");
});

test("Pick up by someone else: the call buttons say that they call the receiver", async ({ browser }) => {
  const s = await readyItem();
  const p = await onPhone(browser, DIR_COUNTER);
  await p.goto(`/pickup?code=${s.code}`);
  await expect(p.getByText("Call the receiver", { exact: true })).toHaveCount(0);
  await p.getByRole("button", { name: /Someone else/ }).click();
  await expect(p.getByText("Call the receiver", { exact: true })).toBeVisible();
  await expect(p.getByText("Type the name in step 2 below.")).toBeVisible();
  // On a computer there are no call buttons, so the words are not there too.
  await p.setViewportSize({ width: 1280, height: 800 });
  await expect(p.getByText("Call the receiver", { exact: true })).toBeHidden();
});

test("long lists have short rows, and the tools stay on one line", async ({ browser }) => {
  const p = await onPhone(browser, OWNER);
  for (const [url, most] of [
    ["/requests", 125],
    ["/places", 105],
    ["/messages", 100],
    ["/alerts", 150], // the whole text of an alert is shown, it can be 3 lines
  ] as const) {
    await p.goto(url);
    const row = p.getByTestId("short-row").first();
    expect((await place(row)).height, url).toBeLessThan(most);
    const line = await middle(p.locator("[data-search] input, input[type=search]").filter({ visible: true }).first());
    const filter = p.getByRole("button", { name: /^Filter/ }).filter({ visible: true });
    expect(Math.abs((await middle(filter)) - line), url).toBeLessThan(4);
    expect(await fits(p), url).toBe(true);
  }
  await p.goto("/places");
  const add = p.getByRole("button", { name: "Add branch" });
  expect(
    Math.abs((await middle(add)) - (await middle(p.getByLabel("Sort by").filter({ visible: true })))),
  ).toBeLessThan(4);
  // The buttons of a row still work.
  await p.goto("/requests");
  await p.getByRole("button", { name: "Answer", exact: true }).filter({ visible: true }).first().click();
  await expect(p.getByRole("dialog")).toBeVisible();
});

test("Item window: Call and WhatsApp side by side, and More opens a tidy list", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter));
  const p = await onPhone(browser, MANAGER);
  await p.goto(`/shipments?open=${s.id}`);
  const win = p.getByRole("dialog");
  const calls = win.getByRole("link", { name: /^Call / });
  await expect(calls).toHaveCount(2);
  for (const i of [0, 1])
    expect(
      Math.abs((await middle(calls.nth(i))) - (await middle(win.getByRole("link", { name: /^WhatsApp / }).nth(i)))),
    ).toBeLessThan(3);
  const list = win.getByTestId("more-actions");
  await expect(list.getByRole("button", { name: "Change" })).toBeHidden();
  await win.getByRole("button", { name: "More" }).click();
  const boxes = [];
  for (const b of await list.locator("> *").all()) boxes.push(await place(b));
  expect(boxes.length).toBeGreaterThanOrEqual(4);
  expect(new Set(boxes.map((b) => Math.round(b.x))).size).toBe(1);
  expect(new Set(boxes.map((b) => Math.round(b.width))).size).toBe(1);
  await list.getByRole("button", { name: "Change" }).click();
  await expect(p.getByRole("dialog").last()).toBeVisible();
});

test("the long text at the top is only on bigger screens", async ({ browser }) => {
  const p = await onPhone(browser, COUNTER);
  await p.goto("/customers");
  const text = p.getByText("Saved senders and receivers.", { exact: false });
  await expect(p.getByRole("heading", { name: "Customers" })).toBeVisible();
  await expect(text).toBeHidden();
  await p.setViewportSize({ width: 1024, height: 768 });
  await expect(text).toBeVisible();
  await p.setViewportSize(phone);
  await p.goto("/shipments/new"); // this one says from which branch, so it stays
  await expect(p.getByText("From Bole, Addis Ababa")).toBeVisible();
});

test("tabs that do not fit show an arrow, and a tap on it shows the next tabs", async ({ browser }) => {
  const p = await onPhone(browser, OWNER);
  await p.goto("/settings");
  const right = p.getByTestId("tabs-right");
  await expect(right).toBeVisible();
  await expect(p.getByTestId("tabs-left")).toHaveCount(0);
  await right.click();
  await expect(p.getByTestId("tabs-left")).toBeVisible();
  await p.goto("/requests"); // two tabs: they fit
  await expect(p.getByRole("tab", { name: "All" })).toBeVisible();
  await expect(right).toHaveCount(0);
});

test("Customers: the buttons of a customer are on one line", async ({ browser }) => {
  const p = await onPhone(browser, COUNTER);
  await p.goto("/customers");
  const row = p.getByTestId("short-row").first();
  const line = await middle(row.getByRole("link", { name: "Shipments" }));
  expect(Math.abs((await middle(row.getByRole("link", { name: /^New shipment/ }))) - line)).toBeLessThan(3);
  expect(await fits(p)).toBe(true);
});
