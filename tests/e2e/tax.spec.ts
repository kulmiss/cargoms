// TIN and VAT in a real browser: the super admin turns it on, the counter sees the VAT, and it is on the receipt.
import { test, expect } from "./fixtures";
import { loginAs, uniquePhone } from "./helpers";
import { branch, call, login, PHONES } from "../api/helpers";

const SHOTS = process.env.TAX_SHOTS; // folder for pictures (only when asked)
const off = async () =>
  call(await login(PHONES.superAdmin), "PUT", "/settings/tax", {
    countryId: (await branch("Bole")).city.country.id,
    tin: "",
    vatNo: "",
    vatOn: false,
    vatPercent: 0,
  });
test.beforeEach(off);
test.afterAll(off);

test("the super admin turns VAT on; the counter, the item, the receipt and the report show it", async ({ browser }) => {
  const admin = await loginAs(browser, PHONES.superAdmin);
  await admin.goto("/settings?tab=tax");
  const box = admin.getByRole("region", { name: "Ethiopia" });
  await box.getByLabel("TIN number").fill("0012345678");
  await box.getByLabel("VAT number").fill("1234500099");
  await box.getByRole("switch").click();
  // On without a percent is not allowed.
  await expect(box.getByRole("button", { name: "Save Ethiopia" })).toBeDisabled();
  await box.getByLabel("VAT percent").fill("15");
  await expect(box.getByText("1,150 ETB")).toBeVisible();
  if (SHOTS) await admin.screenshot({ path: `${SHOTS}/1-settings.png` });
  await box.getByRole("button", { name: "Save Ethiopia" }).click();
  await expect(admin.getByText("Saved.")).toBeVisible();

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
  await page.getByRole("checkbox", { name: "Other", exact: true }).check();
  await expect(page.getByText("VAT (15%)")).toBeVisible();
  await expect(page.getByText("Price before VAT")).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-counter.png` });
  await page.getByRole("button", { name: "Save shipment" }).click();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
  await page.getByRole("link", { name: "Open this shipment" }).click();
  await expect(page.getByText("VAT (15%)")).toBeVisible();
  await expect(page).toHaveURL(/open=/);
  const id = new URL(page.url()).searchParams.get("open")!;

  await page.goto(`/print/${id}?size=label`);
  await expect(page.getByText("TIN: 0012345678")).toBeVisible();
  await expect(page.getByText("VAT number: 1234500099")).toBeVisible();
  await expect(page.getByText("VAT (15%)")).toBeVisible();
  if (SHOTS)
    await page
      .locator(".sheet")
      .first()
      .screenshot({ path: `${SHOTS}/3-receipt.png` });

  await admin.goto("/reports?tab=vat");
  await expect(admin.getByRole("columnheader", { name: "Price before VAT" })).toBeVisible();
  await expect(admin.getByRole("cell", { name: "15%", exact: true }).first()).toBeVisible();
  if (SHOTS) await admin.screenshot({ path: `${SHOTS}/4-report.png` });
});

test("the owner does not see the tab without the right", async ({ browser }) => {
  const owner = await loginAs(browser, PHONES.owner);
  await owner.goto("/settings?tab=tax");
  await expect(owner.getByRole("tab", { name: "Loyalty", exact: true })).toBeVisible();
  await expect(owner.getByRole("tab", { name: "TIN and VAT" })).toHaveCount(0);
});

test("the tab fits on a phone @phone", async ({ browser }) => {
  const admin = await loginAs(browser, PHONES.superAdmin, undefined, { viewport: { width: 375, height: 740 } });
  await admin.goto("/settings?tab=tax");
  await expect(admin.getByRole("region", { name: "Ethiopia" })).toBeVisible();
  expect(await admin.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  if (SHOTS) await admin.screenshot({ path: `${SHOTS}/5-phone.png` });
});

test("saving one country keeps the question for another country that is not saved", async ({ browser }) => {
  const admin = await loginAs(browser, PHONES.superAdmin);
  await admin.goto("/settings?tab=tax");
  await admin.getByRole("region", { name: "Kenya" }).getByLabel("TIN number").fill("KE-1");
  const box = admin.getByRole("region", { name: "Ethiopia" });
  await box.getByLabel("TIN number").fill("ET-1");
  await box.getByRole("button", { name: "Save Ethiopia" }).click();
  await expect(admin.getByText("Saved.")).toBeVisible();
  await admin.getByRole("tab", { name: "Rules" }).click();
  await expect(admin.getByText("Leave without saving?")).toBeVisible();
});
