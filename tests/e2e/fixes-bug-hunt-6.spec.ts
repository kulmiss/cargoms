// Bugs found in the bug hunt of 30 Dec 2026 (see docs/DECISIONS.md): slow or broken internet, and old papers.
import { expect, test, type Page } from "@playwright/test";
import { PHONES, call, login, mustSave } from "../api/helpers";
import { loginAs, uniquePhone } from "./helpers";

/** Slow internet: this address waits until the returned function is called. "came" = the question is on its way. */
async function hold(page: Page, address: RegExp, method: string) {
  let letGo = () => {};
  const wait = new Promise<void>((done) => (letGo = done));
  let asked = () => {};
  const came = new Promise<void>((done) => (asked = done));
  await page.route(address, async (r) => {
    if (r.request().method() !== method) return r.fallback();
    asked();
    await wait;
    await r.continue();
  });
  return { came, letGo };
}

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("branding: a text typed while the logo uploads is not put back", async ({ browser }) => {
  const page = await loginAs(browser, "0900000000");
  await page.goto("/settings");
  await page.getByText("Branding", { exact: true }).click();
  const slogan = page.getByRole("textbox", { name: "Slogan" });
  await slogan.fill("Before the upload");
  const net = await hold(page, /\/api\/v1\/uploads/, "POST");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
  await net.came;
  await slogan.fill("Typed while it goes up");
  net.letGo();
  await expect(page.getByRole("button", { name: "Remove" }).first()).toBeVisible();
  await expect(slogan).toHaveValue("Typed while it goes up");
});

test("money check: an amount typed while the first one is being saved stays", async ({ browser }) => {
  const counter = await login(PHONES.boleCounter);
  await mustSave(counter, {});
  const page = await loginAs(browser, "0911000010");
  await page.goto("/money-check");
  const boxes = page.getByPlaceholder(/Counted cash|Checked amount/);
  await boxes.first().fill("11");
  const net = await hold(page, /\/api\/v1\/money-check$/, "PUT");
  await page.getByRole("button", { name: "Save (not confirmed)" }).click();
  await net.came;
  await boxes.first().fill("1122");
  net.letGo();
  await expect(page.getByText("Saved. Not confirmed yet.")).toBeVisible();
  await page.waitForTimeout(500); // the day is loaded again
  await expect(boxes.first()).toHaveValue("1122");
});

test("settings, rules: only the changed rule is sent", async ({ browser }) => {
  const page = await loginAs(browser, "0911000001");
  await page.goto("/settings");
  await page.getByText("Rules", { exact: true }).click();
  const box = page.getByRole("spinbutton", { name: /Max weight per box/ });
  const old = await box.inputValue();
  const send = async (kg: string) => {
    await box.fill(kg);
    const asked = page.waitForRequest((r) => r.url().endsWith("/api/v1/settings") && r.method() === "PATCH");
    await page.getByRole("button", { name: "Save rules" }).click();
    return (await asked).postDataJSON();
  };
  expect(await send("47")).toEqual({ maxWeightKg: 47 });
  await expect(page.getByRole("button", { name: "Save rules" })).toBeEnabled();
  expect(await send(old)).toEqual({ maxWeightKg: Number(old) });
});

test("log out without internet: the person stays, and is told", async ({ browser }) => {
  const page = await loginAs(browser, "0911000010");
  await page.goto("/customers");
  await page.route(/\/api\/v1\/auth\/logout/, (r) => r.abort());
  const press = async () => {
    await page
      .getByRole("button", { name: /Berhanu|manager|account/i })
      .first()
      .click();
    await page.getByRole("button", { name: "Log out" }).click();
  };
  await press();
  await expect(page.getByText(/You are still logged in/)).toBeVisible();
  await expect(page).toHaveURL(/\/customers/);
});

test("a cancelled item: the receipt says it, and nobody has to pay", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter), { payer: "RECEIVER" });
  const boss = await login(PHONES.boleManager);
  expect((await call(boss, "POST", `/shipments/${s.id}/cancel`, { reason: "wrong city" })).status).toBe(200);
  const page = await loginAs(browser, "0911000010");
  await page.goto(`/shipments?open=${s.id}`);
  const panel = page.getByRole("dialog");
  await expect(panel.getByText("Cancelled: wrong city")).toBeVisible();
  await expect(panel.getByText("Nothing to pay")).toBeVisible();
  await expect(panel.getByText(/Still to pay/)).toHaveCount(0);
  await expect(page.getByRole("row", { name: new RegExp(s.code) }).getByText("not paid")).toHaveCount(0);
  await page.goto(`/print/${s.id}?doc=receipt`);
  await expect(page.getByText("CANCELLED", { exact: true })).toBeVisible();
  await expect(page.getByText("Nothing to pay")).toBeVisible();
  await expect(page.getByText("NOT PAID")).toHaveCount(0);
});

test("Ctrl+Enter is held down while the item is saved: the code stays on the screen", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  await page.goto("/shipments/new");
  await page.getByRole("radio", { name: "Dire Dawa (DIR)" }).check();
  await page.getByRole("combobox", { name: "Pickup branch" }).selectOption({ index: 1 });
  const phones = page.getByRole("textbox", { name: /^Phone/ });
  const names = page.getByRole("textbox", { name: "Full name" });
  await phones.nth(0).fill(uniquePhone("0918"));
  await names.nth(0).fill("Held Sender");
  await phones.nth(1).fill(uniquePhone("0919"));
  await names.nth(1).fill("Held Receiver");
  await page.getByRole("checkbox", { name: "Other", exact: true }).check();
  await expect(page.getByText(/[1-9]\d* ETB/).first()).toBeVisible(); // the price is here
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/v1/shipments") && r.request().method() === "POST");
  await page.evaluate(() => {
    let first = true;
    const key = () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, repeat: !first }));
      first = false;
    };
    key();
    setInterval(key, 40);
  });
  await saved;
  await page.waitForTimeout(1500);
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
});

test("one failed search or filter does not say 'This did not load' in the next window", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter), {});
  const page = await loginAs(browser, "0911000010");
  await page.goto("/shipments");
  const row = page.getByRole("row", { name: new RegExp(s.code) });
  await expect(row).toBeVisible();
  // The internet is away for a moment: the search on top, and the search of the list.
  await page.route(/\/api\/v1\/(search|shipments)\?/, (r) => r.abort());
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByPlaceholder(/Page, code/).fill(s.code);
  await expect(page.getByText(/No connection/).first()).toBeVisible();
  await page.keyboard.press("Escape");
  const box = page.getByPlaceholder("Code, phone or name");
  await box.fill(s.code.slice(0, 5));
  await expect(page.getByText("This did not load")).toBeVisible();
  await page.unroute(/\/api\/v1\/(search|shipments)\?/);
  await box.fill(s.code);
  await expect(row).toBeVisible();
  const net = await hold(page, new RegExp(`/api/v1/shipments/${s.id}`), "GET");
  await row.click();
  await net.came;
  await page.waitForTimeout(300);
  await expect(page.getByText("This did not load")).toHaveCount(0);
  net.letGo();
  await expect(page.getByRole("dialog").getByText("Test Sender")).toBeVisible();
});

test("no internet is not 'nothing there': prices, board, reports and supplies say that they did not load", async ({
  browser,
}) => {
  const page = await loginAs(browser, "0911000001");
  const stop = (address: RegExp) => page.route(address, (r) => r.abort());

  await stop(/\/api\/v1\/cities$/);
  await page.goto("/prices");
  await expect(page.getByText("This did not load").first()).toBeVisible();
  await expect(page.getByText("First add at least 2 cities")).toHaveCount(0);
  await page.unroute(/\/api\/v1\/cities$/);
  await page.getByRole("button", { name: "Try again" }).first().click();
  await expect(page.getByRole("combobox", { name: "From city" })).toBeVisible();

  await stop(/\/api\/v1\/shipments\?/);
  await page.goto("/shipments?view=board");
  await expect(page.getByRole("region", { name: "Saved" }).getByText("This did not load")).toBeVisible();

  await stop(/\/api\/v1\/reports$/);
  await page.goto("/reports");
  // While the smart report still loads (Safari is slower here), its box says it too. When it is there, one stays.
  await expect(page.getByText("What we see")).toBeVisible();
  await expect(page.getByText("This did not load")).toHaveCount(1);

  await stop(/\/api\/v1\/supplies\/items$/);
  await page.goto("/supplies");
  await page.getByRole("button", { name: "Send supplies to a branch" }).click();
  const give = page.getByRole("dialog", { name: "Send supplies to a branch" });
  await expect(give.getByText("This did not load")).toBeVisible();
  await expect(give.getByText("The supply list is empty")).toHaveCount(0);
});

test("a long report table can be moved with the keyboard", async ({ browser }) => {
  const page = await loginAs(browser, "0911000001");
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto("/reports?tab=money");
  const box = page.locator("div.overflow-auto", { has: page.getByRole("table") });
  await expect(box).toHaveAttribute("tabindex", "0");
  await box.focus();
  await page.keyboard.press("End");
  await expect.poll(() => box.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
});
