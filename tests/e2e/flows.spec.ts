// The most important daily flows, clicked in a real browser.
import { test, expect, type Page } from "./fixtures";
import { loginAs, uniquePhone } from "./helpers";
import { call, login, PHONES, mustSave, readyItem, sendToAirport } from "../api/helpers";

// A tiny real PNG photo (1x1 pixel)
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function fillNewShipment(page: Page, o: { senderPhone: string; receiverPhone: string; inside: string }) {
  await page.goto("/shipments/new");
  await page.getByRole("radio", { name: "Dire Dawa (DIR)" }).check();
  await page
    .getByRole("combobox", { name: "Pickup branch" })
    .selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  const phones = page.getByRole("textbox", { name: /^Phone/ });
  const names = page.getByRole("textbox", { name: "Full name" });
  await phones.nth(0).fill(o.senderPhone);
  await names.nth(0).fill("Browser Sender");
  await phones.nth(1).fill(o.receiverPhone);
  await names.nth(1).fill("Browser Receiver");
  await page.getByRole("checkbox", { name: "Other", exact: true }).check();
  await page.getByPlaceholder(/More details/).fill(o.inside);
}

test("counter saves an item, paid by telebirr with a photo of the payment", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  await fillNewShipment(page, {
    senderPhone: uniquePhone("0912"),
    receiverPhone: uniquePhone("0913"),
    inside: "Shoes and clothes",
  });
  await page.getByRole("combobox", { name: "How does the sender pay?" }).selectOption({ label: "telebirr" });
  // The payment proof photo (this uses the upload page that was missing before)
  await page
    .locator('input[type="file"]')
    .last()
    .setInputFiles({ name: "proof.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText(/Change photo/).last()).toBeVisible();
  await page.getByRole("button", { name: "Save shipment" }).click();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
  await expect(page.getByText(/^ADD-\d{5,6}$/).first()).toBeVisible();
});

test("double click on Save makes only ONE item", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  const sender = uniquePhone("0914");
  await fillNewShipment(page, { senderPhone: sender, receiverPhone: uniquePhone("0915"), inside: "Books" });
  await page.getByRole("button", { name: "Save shipment" }).dblclick();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
  await page.waitForTimeout(1500); // let a second request finish, if there was one
  const t = await login(PHONES.boleCounter);
  const found = await call(t, "GET", `/shipments?q=${sender.slice(1)}`);
  expect(found.data.shipments).toHaveLength(1);
});

test("empty form: Save shows what is missing, nothing is saved", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  await page.goto("/shipments/new");
  await page.getByRole("radio", { name: "Dire Dawa (DIR)" }).check();
  await page
    .getByRole("combobox", { name: "Pickup branch" })
    .selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  await page.getByRole("button", { name: "Save shipment" }).click();
  await expect(page.getByText(/Please type the sender/).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toHaveCount(0);
});

test("manager makes a flight batch and adds the waiting item", async ({ browser }) => {
  const t = await login(PHONES.boleCounter);
  const s = await mustSave(t);
  const page = await loginAs(browser, "0911000010");
  await page.goto("/batches");
  await page.getByRole("button", { name: "New batch" }).click();
  await page.getByRole("combobox", { name: /To city/ }).selectOption({ label: "Dire Dawa (DIR)" });
  await page.getByRole("textbox", { name: /Flight number/ }).fill("ET 123");
  // An empty batch first (all waiting items are ticked at the start).
  await page.getByRole("checkbox", { name: /waiting$/ }).uncheck();
  await page.getByRole("button", { name: "Make batch", exact: true }).click();
  await expect(page).toHaveURL(/\/batches\/[a-z0-9]+$/);
  await page.getByRole("button", { name: /Add items/ }).click();
  // All waiting items are ticked at first. Untick all, then tick only our item.
  await page.getByRole("checkbox", { name: /^All \(/ }).uncheck();
  await page.getByRole("checkbox", { name: new RegExp("^" + s.code) }).check();
  await page.getByRole("button", { name: /^Add 1 item/ }).click();
  await expect(page.getByRole("cell", { name: s.code })).toBeVisible();
  await page.getByRole("button", { name: "Given to airline" }).click();
  await expect(page.getByRole("heading", { name: "Are the boxes really with the airline?" })).toBeVisible();
  await page.getByRole("button", { name: "Yes, the airline has them" }).click();
  await expect
    .poll(async () => (await call(await login(PHONES.owner), "GET", `/shipments/${s.id}`)).data.shipment.status)
    .toBe("AT_AIRPORT");
});

test("pick up with the code: wrong code is not found, right code + ID check hands it out", async ({ browser }) => {
  const s = await readyItem();
  const page = await loginAs(browser, "0911000021"); // Dire Dawa counter
  await page.goto("/pickup");
  const box = page.getByRole("textbox", { name: /Code/ });
  await box.fill("ADD-00000");
  await box.press("Enter");
  await expect(page.getByText("No item found for your branch")).toBeVisible();

  await box.fill(s.code);
  await box.press("Enter");
  // One exact code opens the item at once
  const done = page.getByRole("button", { name: "Done — give the item" });
  await expect(done).toBeDisabled(); // ID not checked yet
  await page.getByRole("checkbox", { name: /I checked the ID card/ }).check();
  await page.getByRole("button", { name: "The receiver", exact: true }).click();
  await expect(done).toBeEnabled();
  await done.click();
  await expect(page.getByText(/given|picked up|done/i).first()).toBeVisible();
  await expect
    .poll(async () => (await call(await login(PHONES.owner), "GET", `/shipments/${s.id}`)).data.shipment.status)
    .toBe("PICKED_UP");
});

test("an item that is not for this branch is not found at pickup", async ({ browser }) => {
  const t = await login(PHONES.boleCounter);
  const s = await mustSave(t, { to: "Mekelle Center" });
  await sendToAirport([s.id], "Mekelle Center");
  const page = await loginAs(browser, "0911000021"); // Dire Dawa counter
  await page.goto("/pickup");
  const box = page.getByRole("textbox", { name: /Code/ });
  await box.fill(s.code);
  await box.press("Enter");
  await expect(page.getByText("No item found for your branch")).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(s.code) })).toHaveCount(0);
});

test("@phone counter can log in and open New shipment on a phone screen", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  await page.goto("/shipments/new");
  await expect(page.getByRole("button", { name: "Save shipment" })).toBeVisible();
});

test("customers page has pages: Next shows the next customers", async ({ browser }) => {
  const page = await loginAs(browser, "0911000010"); // Bole manager
  await page.goto("/customers");
  const footer = page.getByText(/^Showing 1 to \d+ of \d+$/);
  await expect(footer).toBeVisible();
  const total = Number((await footer.textContent())!.split(" of ")[1]);
  expect(total).toBeGreaterThan(100); // more than the old limit of 100
  const firstName = await page.locator("tbody tr").first().textContent();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText(new RegExp(`^Showing \\d+ to \\d+ of ${total}$`))).toBeVisible();
  await expect(page.getByText(/^Showing 1 to/)).toHaveCount(0);
  // Wait for the new rows: the footer can change a moment before the rows (slower over HTTPS).
  await expect(page.locator("tbody tr").first()).not.toHaveText(firstName!);
});

test("long lists have pages: batches, alerts and activity log", async ({ browser }) => {
  const page = await loginAs(browser, "0911000001"); // owner
  for (const path of ["/batches", "/alerts", "/activity"]) {
    await page.goto(path);
    if (path === "/batches") {
      const all = page.waitForResponse((r) => r.url().includes("/api/v1/batches?status=&"));
      await page.getByRole("tab", { name: "All", exact: true }).click();
      const want = (await (await all).json()).total;
      await expect(page.getByText(new RegExp(`^Showing 1 to \\d+ of ${want}$`))).toBeVisible();
    }
    const footer = page.getByText(/^Showing 1 to \d+ of \d+$/);
    await expect(footer).toBeVisible();
    const total = Number((await footer.textContent())!.split(" of ")[1]);
    if (total > 25) {
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await expect(page.getByText(new RegExp(`^Showing 26 to \\d+ of ${total}$`))).toBeVisible();
    }
  }
});
