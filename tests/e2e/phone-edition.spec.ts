// The 10 changes for phones (26 Dec 2026, see docs/DECISIONS.md).
import { chromium, type Browser } from "@playwright/test";
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { branch, call, login, mustSave, readyItem, PHONES } from "../api/helpers";
import { testDb } from "../api/db";

const phone = { width: 375, height: 740 };
const OWNER = "0911000001";
const COUNTER = "0911000011"; // Bole
const DIR_COUNTER = "0911000021"; // Dire Dawa

async function onPhone(browser: Browser, who: string) {
  const p = await loginAs(browser, who);
  await p.setViewportSize(phone);
  return p;
}

test("Shipments: the tools are on one line, and at least 6 items fit", async ({ browser }) => {
  const p = await onPhone(browser, OWNER);
  await p.goto("/shipments");
  const rows = p.getByTestId("short-row");
  await expect(rows.first()).toBeVisible();
  const y = async (l: ReturnType<typeof p.locator>) => {
    const b = (await l.boundingBox())!;
    return Math.round(b.y + b.height / 2);
  };
  const line = await y(p.getByPlaceholder("Code, phone or name"));
  expect(Math.abs((await y(p.getByRole("button", { name: "Filter" }))) - line)).toBeLessThan(4);
  expect(Math.abs((await y(p.getByLabel("Sort by").filter({ visible: true }))) - line)).toBeLessThan(4);
  const bar = (await p.getByRole("navigation", { name: "Main pages" }).boundingBox())!.y;
  const sixth = (await rows.nth(5).boundingBox())!;
  expect(sixth.y + sixth.height).toBeLessThanOrEqual(bar);
});

test("Call and WhatsApp use the customer's full number, only on phones, and can be turned off", async ({ browser }) => {
  const s = await readyItem();
  const owner = await login(PHONES.owner);
  const to = (await call(owner, "GET", `/shipments/${s.id}`)).data.shipment.receiver;
  const p = await onPhone(browser, DIR_COUNTER);
  await p.goto(`/pickup?code=${s.code}`);
  await expect(p.getByRole("link", { name: `Call ${to.name}` })).toHaveAttribute("href", `tel:${to.phone}`);
  await expect(p.getByRole("link", { name: `WhatsApp ${to.name}` })).toHaveAttribute(
    "href",
    `https://wa.me/${to.phone.replace("+", "")}`,
  );
  await p.setViewportSize({ width: 1280, height: 800 });
  await expect(p.getByRole("link", { name: `Call ${to.name}` })).toBeHidden();
  await p.setViewportSize(phone);
  const boss = await login(PHONES.superAdmin);
  const turn = (enabled: boolean) =>
    call(boss, "POST", "/features", { key: "contact_buttons", enabled, confirm: true });
  try {
    expect((await turn(false)).status).toBe(200);
    await p.reload();
    await expect(p.getByText(to.phone)).toBeVisible();
    await expect(p.getByRole("link", { name: `Call ${to.name}` })).toHaveCount(0);
  } finally {
    await turn(true);
  }
});

test("Pick up: Done is always on the screen and does not cover the last button", async ({ browser }) => {
  const s = await readyItem();
  const p = await onPhone(browser, DIR_COUNTER);
  await p.goto(`/pickup?code=${s.code}`);
  const done = p.getByRole("button", { name: "Done — give the item" });
  await expect(done).toBeInViewport({ ratio: 1 });
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(done).toBeInViewport({ ratio: 1 });
  const last = (await p.getByRole("button", { name: /Report damage/ }).boundingBox())!;
  expect(last.y + last.height).toBeLessThan((await done.boundingBox())!.y);
  // The bar with "Menu" is not here, so the menu button is at the top.
  await p.getByRole("button", { name: "Open menu" }).click();
  await expect(p.getByRole("dialog", { name: "Menu" })).toBeVisible();
});

test("the menu comes from the bottom, with a big button for each page and no second menu button", async ({
  browser,
}) => {
  const p = await onPhone(browser, COUNTER);
  await expect(p.getByRole("button", { name: "Open menu" })).toBeHidden();
  await p.getByRole("button", { name: "Menu", exact: true }).click();
  const menu = p.getByRole("dialog", { name: "Menu" });
  const link = menu.getByRole("link", { name: "Customers" });
  await expect(link).toBeVisible();
  await expect.poll(async () => (await link.boundingBox())!.height).toBeGreaterThanOrEqual(64);
  await p.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  // A phone on its side has no bar at the bottom, so the button at the top is there.
  await p.setViewportSize({ width: 740, height: 360 });
  await p.getByRole("button", { name: "Open menu" }).click();
  await menu.getByRole("link", { name: "Customers" }).click();
  await expect(p).toHaveURL(/\/customers/);
  await expect(menu).toHaveCount(0);
});

test("New shipment: the note is closed until it is needed, and what was typed stays", async ({ browser }) => {
  const p = await onPhone(browser, COUNTER);
  await p.goto("/shipments/new");
  const note = p.getByLabel("Note (optional)");
  await expect(p.getByRole("button", { name: "Add a note" })).toBeVisible();
  await expect(note).toBeHidden();
  await p.getByRole("button", { name: "Add a note" }).click();
  await note.fill("Glass");
  await note.fill(""); // empty again: the box does not close under the finger
  await expect(note).toBeVisible();
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.reload();
  await expect(p.getByLabel("Note (optional)")).toBeVisible();
});

test("Reports: dates and branch are behind one button, and the lines are cards", async ({ browser }) => {
  const p = await onPhone(browser, OWNER);
  await p.goto("/reports?tab=money");
  await expect(p.getByTestId("report-cards")).toBeVisible();
  await expect(p.getByRole("table")).toBeHidden();
  await expect(p.getByLabel("Dates")).toBeHidden();
  const button = p.getByRole("button", { name: /Last 30 days · All branches/ });
  await button.click();
  await p.getByLabel("Dates").selectOption({ label: "Last 7 days" });
  await expect(p.getByRole("button", { name: /Last 7 days · All branches/ })).toBeVisible();
});

/** A batch of the Bole driver with this many items. */
async function trip(items: number) {
  const counter = await login(PHONES.boleCounter);
  const manager = await login(PHONES.boleManager);
  const saved = [];
  for (let i = 0; i < items; i++) saved.push(await mustSave(counter));
  const driver = await testDb.user.findUniqueOrThrow({ where: { phone: PHONES.boleDriver } });
  const made = await call(manager, "POST", "/batches", {
    toCityId: (await branch("Dire Dawa Center")).cityId,
    flightNumber: "ET1",
    driverOutId: driver.id,
  });
  await call(manager, "POST", `/batches/${made.data.batch.id}/items`, { add: saved.map((s) => s.id) });
  return { code: made.data.batch.code as string, id: made.data.batch.id as string, saved };
}

test("My trips: short cards, a tap opens one", async ({ browser }) => {
  await trip(1);
  const b = await trip(1);
  const p = await onPhone(browser, "0911000060");
  await p.goto("/trips");
  // The whole code: another trip can have a longer code that starts the same (B-ADD-0640 and B-ADD-064065).
  const card = p.locator("div.card").filter({ hasText: new RegExp(`${b.code}(?!\\d)`) });
  const scan = card.getByRole("link", { name: "Scan boxes at the airport" });
  await expect(card).toContainText("0 of 1 box");
  await expect(scan).toBeHidden();
  await card.getByRole("button", { name: `Open trip ${b.code}` }).click();
  await expect(scan).toBeVisible();
  await card.getByRole("button", { name: `Close trip ${b.code}` }).click();
  await expect(scan).toBeHidden();
});

test("Scan: a working camera fills the screen, counts the boxes, and Back closes only the camera", async ({
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chrome has a test camera");
  const b = await trip(2);
  const chrome = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH,
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  });
  try {
    const p = await loginAs(chrome, "0911000060");
    await p.setViewportSize(phone);
    await p.goto(`/scan?step=AIRPORT_OUT&camera=1&trip=${b.id}`);
    const big = p.getByTestId("big-camera");
    await expect(big).toBeVisible();
    await expect(big.getByText("0 of 2 boxes")).toBeVisible();
    await expect(big.getByText("2 left")).toBeVisible();
    await p.goBack();
    await expect(big).toHaveCount(0);
    await expect(p).toHaveURL(/\/scan/);
    await expect(p.getByRole("button", { name: "Scan with the camera" })).toBeVisible();
  } finally {
    await chrome.close();
  }
});
