// Phone and tablet screens. These run on: Pixel 7, iPhone SE size, iPad Mini size (and the real iPhone engine on GitHub).
import { test, expect } from "@playwright/test";
import { loginAs, uniquePhone } from "./helpers";
import { call, login, PHONES, readyItem } from "../api/helpers";

test("@phone no page is wider than the screen (no side scrolling)", async ({ browser }) => {
  const page = await loginAs(browser, "0911000010"); // Bole manager sees most pages
  for (const path of [
    "/",
    "/shipments",
    "/shipments?view=board",
    "/shipments/new",
    "/pickup",
    "/scan",
    "/customers",
    "/batches",
    "/money-check",
    "/requests",
    "/alerts",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    // The Board scrolls inside its own box on purpose. The page itself must not.
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(wide, `${path} is ${wide}px wider than the screen`).toBeLessThanOrEqual(1);
  }
});

test("@phone the menu opens, and a page can be picked from it", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  // Big screens show the side menu all the time (no menu button).
  test.skip((page.viewportSize()?.width ?? 0) >= 1024, "big screen: the menu is always open");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Customers", exact: true }).click();
  await expect(page).toHaveURL(/\/customers/);
  await expect(page.getByRole("button", { name: "Close menu" })).toHaveCount(0);
});

test("@phone a counter saves a full item on a phone", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  await page.goto("/shipments/new");
  await page.getByRole("combobox", { name: "Pickup city" }).selectOption({ label: "Dire Dawa (DIR)" });
  await page
    .getByRole("combobox", { name: "Pickup branch" })
    .selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  const phones = page.getByRole("textbox", { name: /^Phone/ });
  const names = page.getByRole("textbox", { name: "Full name" });
  await phones.nth(0).fill(uniquePhone("0916"));
  await names.nth(0).fill("Phone Sender");
  await phones.nth(1).fill(uniquePhone("0917"));
  await names.nth(1).fill("Phone Receiver");
  await page.getByPlaceholder(/What is inside/).fill("Clothes");
  await page.getByRole("button", { name: "Save shipment" }).click();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
});

test("@phone pickup works on a phone: code, ID check, give the item", async ({ browser }) => {
  const s = await readyItem();
  const page = await loginAs(browser, "0911000021"); // Dire Dawa counter
  await page.goto("/pickup");
  const box = page.getByRole("textbox", { name: /Code/ });
  await box.fill(s.code);
  await box.press("Enter");
  const done = page.getByRole("button", { name: "Done — give the item" });
  await page.getByRole("checkbox", { name: /I checked the ID card/ }).check();
  await page.getByRole("button", { name: "The receiver", exact: true }).click();
  await done.click();
  await expect
    .poll(async () => (await call(await login(PHONES.owner), "GET", `/shipments/${s.id}`)).data.shipment.status)
    .toBe("PICKED_UP");
});
