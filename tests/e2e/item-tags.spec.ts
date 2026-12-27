// Item tags in a real browser: the super admin adds one, the counter picks two, and they are on the receipt.
import { test, expect } from "./fixtures";
import { loginAs, uniquePhone } from "./helpers";
import { PHONES } from "../api/helpers";
import { testDb } from "../api/db";

const SHOTS = process.env.TAG_SHOTS; // folder for pictures (only when asked)
test.afterAll(async () => {
  await testDb.itemTag.deleteMany({ where: { name: { startsWith: "Toys" } } });
});

test("@phone the super admin adds a tag, the counter picks two, and the receipt shows both", async ({ browser }) => {
  const name = `Toys ${Date.now()}`;
  const admin = await loginAs(browser, PHONES.superAdmin);
  await admin.goto("/settings?tab=tags");
  await expect(admin.getByRole("switch", { name: "Clothes: in use" })).toBeVisible();
  if (SHOTS) await admin.screenshot({ path: `${SHOTS}/1-list.png` });
  await admin.getByRole("button", { name: "Add tag" }).click();
  await admin.getByRole("dialog").getByLabel("Name").fill(name);
  await admin.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(admin.getByRole("switch", { name: `${name}: in use` })).toBeVisible();

  const page = await loginAs(browser, PHONES.boleCounter);
  await page.goto("/shipments/new");
  await page.getByRole("radio", { name: "Dire Dawa (DIR)" }).check();
  await page
    .getByRole("combobox", { name: "Pickup branch" })
    .selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  const phones = page.getByRole("textbox", { name: /^Phone/ });
  const names = page.getByRole("textbox", { name: "Full name" });
  await phones.nth(0).fill(uniquePhone("0918"));
  await names.nth(0).fill("Sara Bekele");
  await phones.nth(1).fill(uniquePhone("0919"));
  await names.nth(1).fill("Dawit Alemu");
  // Not picked: nothing is saved, and the screen says why.
  await page.getByRole("button", { name: "Save shipment" }).click();
  await expect(page.getByText("Box 1: please pick what is inside.").first()).toBeVisible();
  await page.getByRole("checkbox", { name, exact: true }).check();
  await page.getByRole("checkbox", { name: "Clothes", exact: true }).check();
  await page.getByPlaceholder(/More details/).fill("For a small child");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-counter.png`, fullPage: true });
  await page.getByRole("button", { name: "Save shipment" }).click();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
  await page.getByRole("link", { name: "Open this shipment" }).click();
  await expect(page.getByText(`Clothes, ${name} - For a small child`)).toBeVisible();
  await expect(page).toHaveURL(/open=/);
  const id = new URL(page.url()).searchParams.get("open")!;

  // Change it in the window: the tags of the item are picked already.
  // On a phone the button is under "More".
  const change = page.getByRole("button", { name: "Change", exact: true });
  const more = page.getByRole("button", { name: /^More/ });
  await expect(change.or(more).first()).toBeVisible();
  if (!(await change.isVisible())) await more.click();
  await change.click();
  for (const tag of [name, "Clothes"])
    await expect(page.getByRole("dialog").getByRole("checkbox", { name: tag, exact: true })).toBeChecked();
  await page.waitForTimeout(SHOTS ? 500 : 0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/3-change.png` });

  await page.goto(`/print/${id}?size=label`);
  await expect(page.getByText(`Item 1 - Clothes, ${name}`)).toBeVisible();
  await expect(page.getByText("For a small child")).toHaveCount(0);
});

test("the owner does not see the tab", async ({ browser }) => {
  const owner = await loginAs(browser, PHONES.owner);
  await owner.goto("/settings");
  await expect(owner.getByRole("tab", { name: "Payment types" })).toBeVisible();
  await expect(owner.getByRole("tab", { name: "Item tags" })).toHaveCount(0);
});
