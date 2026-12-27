// UI and UX fixes, sixth round (25 Dec 2026): bad internet, two people on one item, a new company, few rights,
// only the keyboard, the Ethiopian calendar and very big letters.
import { chromium } from "@playwright/test";
import { test, expect, type Page } from "./fixtures";
import { loginAs } from "./helpers";
import { BASE, PHONES, branch, call, login, mustSave, randomPhone, readyItem, saveItem } from "../api/helpers";

const MANAGER = "0911000010";
const COUNTER = "0911000011";
const DIRE_COUNTER = "0911000021";
const OWNER = "0911000001";
const field = (p: Page, name: string) => p.locator(`[data-field="${name}"]`);

/** The server gets the request and saves, but its answer never comes back (once). */
const cutOnce = async (p: Page, url: string) => {
  let cut = false;
  await p.route(url, async (r) => {
    if (r.request().method() !== "POST" || cut) return r.continue();
    cut = true;
    await r.fetch();
    await r.abort();
  });
};
async function fillShipment(p: Page, name: string) {
  await p.goto("/shipments/new");
  await p.getByRole("radio", { name: "Dire Dawa (DIR)" }).check();
  await field(p, "sender.phone").fill(randomPhone());
  await field(p, "sender.name").fill(name);
  await field(p, "receiver.phone").fill(randomPhone());
  await field(p, "receiver.name").fill("Receiver Six");
  await p.getByRole("checkbox", { name: "Clothes", exact: true }).check();
  await field(p, "boxes.0.weightKg").fill("2");
}
const found = async (name: string) =>
  (await call(await login(PHONES.owner), "GET", `/shipments?q=${encodeURIComponent(name)}`)).data.total as number;

test("new shipment: the internet stops just after Save, and Save again does not save two times", async ({
  browser,
}) => {
  const p = await loginAs(browser, COUNTER);
  const name = `Cut ${Date.now()}`;
  await fillShipment(p, name);
  await cutOnce(p, "**/api/v1/shipments");
  const save = p.getByRole("button", { name: "Save shipment" }).first();
  await save.click();
  await expect(p.getByText("No connection. Check your internet").first()).toBeVisible();
  await save.click();
  await expect(p.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
  expect(await found(name)).toBe(1);
  // The next one is a new shipment, not the same again.
  await p.getByRole("button", { name: /^New shipment/ }).click();
  await expect(field(p, "sender.phone")).toHaveValue("");
});

test("the login ends while a form is filled: log in here, and nothing typed is lost", async ({ browser }) => {
  const p = await loginAs(browser, COUNTER);
  const name = `Kept ${Date.now()}`;
  await fillShipment(p, name);
  await p.context().clearCookies();
  await p.getByRole("button", { name: "Save shipment" }).first().click();
  const w = p.getByRole("dialog", { name: "Please log in again" });
  await expect(w).toBeVisible();
  await w.locator("input[type=password]").fill("wrong-one-1");
  await w.getByRole("button", { name: "Log in" }).click();
  await expect(
    w
      .getByRole("alert")
      .or(w.getByText(/not right|wrong/i))
      .first(),
  ).toBeVisible();
  await w.locator("input[type=password]").fill("demo1234");
  await w.getByRole("button", { name: "Log in" }).click();
  await expect(w).toBeHidden();
  await expect(field(p, "sender.name")).toHaveValue(name);
  await p.getByRole("button", { name: "Save shipment" }).first().click();
  await expect(p.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
});

test("nothing typed: an ended login goes to the login page", async ({ browser }) => {
  const p = await loginAs(browser, COUNTER);
  await p.goto("/pickup");
  await p.context().clearCookies();
  await p.keyboard.type("0911");
  await expect(p).toHaveURL(/\/login/);
});

test("auto logout asks one minute before, and a move of the mouse keeps the login", async ({ browser }) => {
  const p = await loginAs(browser, COUNTER);
  await p.clock.install();
  await p.goto("/pickup");
  await expect(p.getByRole("heading", { name: "Pick up", exact: true })).toBeVisible();
  await p.clock.fastForward("29:20");
  const w = p.getByRole("dialog", { name: "Are you still there?" });
  await expect(w).toContainText(/logged out in \d+ seconds/);
  await p.mouse.move(200, 200);
  await p.mouse.move(210, 210);
  await expect(w).toBeHidden();
  // The login page is slow, and another request of the old page gets "not logged in" just before it opens.
  let onTheWay = () => {};
  const leaving = new Promise<void>((done) => (onTheWay = done));
  let refused = false;
  await p.route("**/api/v1/alerts*", async (r) => {
    await leaving;
    await r.fulfill({ status: 401, json: { error: "Please log in." } }).then(
      () => (refused = true),
      () => {}, // the old page is already closed
    );
  });
  await p.route("**/login?idle=1", async (r) => {
    onTheWay();
    await new Promise((done) => setTimeout(done, 700));
    await r.continue().catch(() => {}); // the browser went to another address
  });
  await p.clock.fastForward("31:00");
  await expect(p.getByText("You were logged out because you did not use the system")).toBeVisible();
  await expect(p).toHaveURL(/\/login\?idle=1/);
  expect(refused).toBe(true);
});

test("two people change one shipment: nobody's note is wiped, and typed text stays", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter));
  const p = await loginAs(browser, COUNTER);
  await p.goto(`/shipments?open=${s.id}`);
  await p.getByRole("button", { name: "Change", exact: true }).click();
  const w = p.getByRole("dialog", { name: `Change ${s.code}` });
  await field(p, "note").fill("Glass inside");
  await call(await login(PHONES.boleManager), "PATCH", `/shipments/${s.id}`, { note: "Call first" });
  await w.getByRole("button", { name: "Save changes" }).click();
  await expect(p.getByText("A coworker just changed this: the note")).toBeVisible();
  await expect(field(p, "note")).toHaveValue("Glass inside");
  await w.getByRole("button", { name: "Save changes" }).click();
  await expect(p.getByText("Changes saved.")).toBeVisible();
});

test("a shipment that was just cancelled closes the change window and shows Cancelled", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter));
  const p = await loginAs(browser, COUNTER);
  await p.goto(`/shipments?open=${s.id}`);
  await p.getByRole("button", { name: "Change", exact: true }).click();
  await field(p, "note").fill("Glass inside");
  await call(await login(PHONES.boleManager), "POST", `/shipments/${s.id}/cancel`, { reason: "Wrong city" });
  await p.getByRole("button", { name: "Save changes" }).click();
  await expect(p.getByText("This shipment was cancelled.")).toBeVisible();
  await expect(p.getByRole("dialog", { name: `Change ${s.code}` })).toBeHidden();
  await expect(p.getByText("Cancelled: Wrong city")).toBeVisible();
});

test("pick up: an item that a coworker just gave out has no green button any more", async ({ browser }) => {
  const s = await readyItem();
  const p = await loginAs(browser, DIRE_COUNTER);
  await p.goto(`/pickup?code=${s.code}`);
  await p.getByText("I checked the ID card").click();
  const t = await login(PHONES.direCounter);
  expect((await call(t, "POST", `/shipments/${s.id}/pickup`, { idChecked: true, who: "receiver" })).status).toBe(200);
  await p.getByRole("button", { name: "Done — give the item" }).click();
  await expect(p.getByText(/already picked up \(.*Do not give it out again/)).toBeVisible();
  await expect(p.getByRole("button", { name: "Done — give the item" })).toBeHidden();
});

test("tracking takes the code as people type it", async ({ page }) => {
  const s = await mustSave(await login(PHONES.boleCounter), { boxes: 2 });
  const [letters, numbers] = s.code.split("-");
  for (const typed of [`${letters.toLowerCase()} ${numbers}`, `${letters}${numbers}`, `${s.code}-2`]) {
    await page.goto("/track");
    await page.getByLabel("Tracking code").fill(typed);
    await page.getByRole("button", { name: "Track" }).click();
    await expect(page.getByRole("heading", { name: "Saved at the branch" })).toBeVisible();
  }
  await page.goto(`/t/${numbers}`);
  await expect(page.getByRole("heading", { name: "Please add the 3 letters" })).toBeVisible();
});

test("a new company sees its first steps, and windows say what is missing", async ({ browser }) => {
  const p = await loginAs(browser, OWNER);
  await p.route("**/api/v1/dashboard", async (r) => {
    const j = await (await r.fetch()).json();
    const setup = { countries: 1, cities: 2, branchCities: 0, categories: 0, prices: 0, workers: 0 };
    await r.fulfill({ json: { ...j, setup } });
  });
  await p.goto("/");
  const steps = p.getByTestId("first-steps");
  await expect(steps.getByLabel("Done")).toHaveCount(2);
  await steps.getByRole("link", { name: "Open: Add a branch in 2 cities" }).click();
  await expect(p).toHaveURL(/\/places/);

  await p.route("**/api/v1/branches", (r) => r.fulfill({ json: { branches: [] } }));
  await p.goto("/money-check");
  await expect(p.getByText("There is no branch yet, so there is no money to check.")).toBeVisible();
  await p.goto("/batches");
  await p.getByRole("button", { name: "New batch" }).click();
  await expect(p.getByRole("dialog").getByText("There is no branch yet.")).toBeVisible();
});

test("a role with few rights: Home shows its pages, and only links that open", async ({ browser }) => {
  const o = await login(PHONES.owner);
  const worker = async (permissions: string[]) => {
    const r = await call(o, "POST", "/roles", { name: `Six ${Date.now()}`, permissions });
    const phone = randomPhone();
    const u = await call(o, "POST", "/users", {
      name: "Few Rights",
      phone,
      password: "pass12345",
      roleId: r.data.role.id,
      branchId: (await branch("Bole")).id,
    });
    expect(u.status).toBe(200);
    return loginAs(browser, phone, "pass12345");
  };
  const main = (p: Page) => p.locator("main");
  const a = await worker(["messages.view"]);
  await main(a).getByRole("link", { name: "Messages" }).click();
  await expect(a.getByRole("heading", { name: "Messages" })).toBeVisible();

  const b = await worker(["shipments.view"]);
  await expect(main(b).getByText("Ready to pick up")).toBeVisible();
  await expect(main(b).getByRole("link", { name: /Coming to my branch/ })).toHaveCount(0);
  await main(b)
    .getByRole("link", { name: /Ready to pick up/ })
    .click();
  await expect(b).toHaveURL(/\/shipments\?status=READY/);
});

test("board: no Scan or Give out button for an item at another branch", async ({ browser }) => {
  const s = await readyItem();
  const card = (p: Page) => p.locator("article", { hasText: s.code });
  const m = await loginAs(browser, MANAGER);
  await m.goto(`/shipments?view=board&q=${s.code}`);
  await expect(card(m)).toBeVisible();
  await expect(card(m).getByRole("link", { name: "Give out" })).toHaveCount(0);
  const d = await loginAs(browser, DIRE_COUNTER);
  await d.goto(`/shipments?view=board&dir=in&q=${s.code}`);
  await expect(card(d).getByRole("link", { name: "Give out" })).toBeVisible();
});

test("only the keyboard: skip the menu, links are one Tab, arrow keys change the tab", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter));
  const p = await loginAs(browser, COUNTER);
  await p.goto("/shipments");
  await expect(p.getByRole("heading", { name: "Shipments" })).toBeVisible();
  await p.keyboard.press("Tab");
  await expect(p.getByRole("button", { name: "Go to the page" })).toBeFocused();
  await p.keyboard.press("Enter");
  await expect(p.locator("main")).toBeFocused();

  const tab = (name: string) => p.getByRole("tab", { name });
  await tab("Sent from my branch").focus();
  await p.keyboard.press("ArrowRight");
  await expect(tab("Coming to my branch")).toBeFocused();
  await expect(tab("Coming to my branch")).toHaveAttribute("aria-selected", "true");

  await p.goto(`/shipments?open=${s.id}`);
  const w = p.getByRole("dialog");
  await w.getByRole("link", { name: "Receipt" }).focus();
  await p.keyboard.press("Tab");
  await expect(w.getByRole("link", { name: "Stickers" })).toBeFocused();
  await expect(w.locator("a button")).toHaveCount(0);
});

test("Ethiopian calendar: charts and date boxes show Ethiopian days", async ({ browser }) => {
  const o = await login(PHONES.owner);
  const calendar = (c: string) => call(o, "PATCH", "/settings", { calendar: c });
  expect((await calendar("ethiopian")).status).toBe(200);
  try {
    const p = await loginAs(browser, MANAGER);
    await p.goto("/");
    await expect(p.getByText("Items per day (last 14 days)")).toBeVisible();
    await expect(p.locator("main").getByText(/^\d+ (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/)).toHaveCount(0);
    await p.goto("/money-check?day=2026-12-24");
    await expect(p.getByTestId("ethiopian-day")).toHaveText("15 Tahsas 2019");
  } finally {
    await calendar("gregorian");
  }
});

test("forgot password: change the number, and send the code again", async ({ page }) => {
  await page.goto("/forgot");
  await page.locator("input[type=tel]").fill("0911999998");
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.getByText(/Send the code again in \d+ seconds/)).toBeVisible();
  await page.getByRole("button", { name: "Change the number" }).click();
  await expect(page.locator("input[type=tel]")).toHaveValue("0911999998");
});

test("long names and big values stay readable in the shipment window", async ({ browser }) => {
  const name = "Wolde".repeat(16);
  const r = await saveItem(await login(PHONES.boleCounter), {
    box: { declaredValue: 99999999 },
    extra: { receiver: { phone: randomPhone(), name } },
  });
  const p = await loginAs(browser, COUNTER);
  await p.setViewportSize({ width: 390, height: 800 });
  await p.goto(`/shipments?open=${r.data.shipment.id}`);
  const w = p.getByRole("dialog");
  await expect(w.getByText("Value 99,999,999")).toBeVisible();
  // The panel slides in from the side, so wait until it stands still.
  await expect(async () => {
    const box = await w.getByText(name).first().boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  }).toPass();
});

test("phone with very big letters (200%): no page is wider than the screen", async ({ browser }) => {
  // The real setting of the browser (Font size: very large), not a style on the page.
  // Only Chrome takes this setting at the start, so this test always opens its own Chrome.
  const big = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
    args: ["--blink-settings=defaultFontSize=32"],
  });
  try {
    // This window does not read playwright.config.ts. The staging copy uses its own test certificate.
    const ctx = await big.newContext({
      viewport: { width: 390, height: 800 },
      baseURL: BASE,
      ignoreHTTPSErrors: !!process.env.TEST_IGNORE_HTTPS_ERRORS,
    });
    await ctx.addCookies(await (await loginAs(browser, MANAGER)).context().cookies());
    const p = await ctx.newPage();
    for (const page of ["/", "/shipments", "/shipments/new", "/pickup", "/money-check", "/batches"]) {
      await p.goto(page);
      await expect(p.getByRole("heading").first()).toBeVisible();
      await p.waitForLoadState("networkidle");
      expect(await p.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe("32px");
      expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), page).toBeLessThanOrEqual(0);
    }
  } finally {
    await big.close();
  }
});
