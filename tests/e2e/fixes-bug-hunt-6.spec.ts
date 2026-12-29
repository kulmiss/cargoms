// Bugs found in the bug hunt of 30 Dec 2026 (see docs/DECISIONS.md): slow or broken internet, and old papers.
import { expect, test, type Page } from "@playwright/test";
import { PHONES, call, login, mustSave } from "../api/helpers";
import { loginAs } from "./helpers";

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
