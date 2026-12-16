// Round 8: weak spots found in the screens. Each test failed BEFORE its fix (see bug-hunt/evidence/R8-*).
import { test, expect } from "@playwright/test";
import { loginAs, uniquePhone } from "./helpers";
import { login, call, PHONES } from "../api/helpers";

test("R8-3 Ctrl+Enter pressed twice very fast (key held down) makes only ONE item", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  const sender = uniquePhone("0916");
  await page.goto("/shipments/new");
  await page.getByRole("combobox", { name: "Pickup city" }).selectOption({ label: "Dire Dawa (DIR)" });
  await page.getByRole("combobox", { name: "Pickup branch" }).selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  const phones = page.getByRole("textbox", { name: /^Phone/ });
  const names = page.getByRole("textbox", { name: "Full name" });
  await phones.nth(0).fill(sender);
  await names.nth(0).fill("Fast Sender");
  await phones.nth(1).fill(uniquePhone("0917"));
  await names.nth(1).fill("Fast Receiver");
  await page.getByPlaceholder(/What is inside/).fill("Books");
  // Two key presses in the same moment, like a held-down key repeating.
  await page.evaluate(() => {
    for (let i = 0; i < 2; i++) window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }));
  });
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
  await page.waitForTimeout(1500);
  const t = await login(PHONES.boleCounter);
  const found = await call(t, "GET", `/shipments?q=${sender.slice(1)}`);
  expect(found.data.shipments).toHaveLength(1);
});

test("R13-1 every box field and the money check filters have a name (screen readers say what they are)", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  await page.goto("/shipments/new");
  await expect(page.getByRole("combobox", { name: "Box 1: category" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Box 1: what is inside" })).toBeVisible();
  const m = await loginAs(browser, "0911000010");
  await m.goto("/money-check");
  await expect(m.getByLabel("Day")).toBeVisible();
});
