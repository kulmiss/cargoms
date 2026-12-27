// Bugs found in the bug hunt of 27 Dec 2026, part 2 (see docs/DECISIONS.md).
import { test, expect } from "./fixtures";
import { loginAs, uniquePhone } from "./helpers";
import { PHONES } from "../api/helpers";
import { testDb } from "../api/db";

const NAME = `Old boxes ${Date.now()}`;
test.afterAll(async () => {
  await testDb.category.deleteMany({ where: { name: NAME } });
});

test("a price category is turned off while the form is open: the form takes it away, and Save works", async ({
  browser,
}) => {
  const old = await testDb.category.create({ data: { name: NAME, mode: "ITEM", sort: 99 } });
  const page = await loginAs(browser, PHONES.boleCounter);
  await page.goto("/shipments/new");
  await page.getByRole("radio", { name: "Dire Dawa (DIR)" }).check();
  await page
    .getByRole("combobox", { name: "Pickup branch" })
    .selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  const phones = page.getByRole("textbox", { name: /^Phone/ });
  const names = page.getByRole("textbox", { name: "Full name" });
  await phones.nth(0).fill(uniquePhone("0918"));
  await names.nth(0).fill("Test Sender");
  await phones.nth(1).fill(uniquePhone("0919"));
  await names.nth(1).fill("Test Receiver");
  await page.getByRole("checkbox", { name: "Clothes", exact: true }).check();
  const category = page.getByRole("combobox", { name: "Box 1: category" });
  await category.selectOption(old.id);

  await testDb.category.update({ where: { id: old.id }, data: { active: false } });
  const save = page.getByRole("button", { name: "Save shipment" });
  await save.click();
  await expect(page.getByText("Box 1: please pick a category.").first()).toBeVisible();
  await expect(category.getByRole("option", { name: NAME })).toHaveCount(0);
  // The list shows the first category now, and the box has it too: there is a price, and Save works.
  await save.click();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
});
