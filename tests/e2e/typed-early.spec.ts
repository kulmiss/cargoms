// On a slow phone a page shows before its code is there. What people type or scan in that moment must stay.
import { test, expect } from "./fixtures";
import { loginAs, slowCode } from "./helpers";

test("Pick up: a code scanned before the page is ready is still searched @phone", async ({ browser }) => {
  const page = await loginAs(browser, "0911000021");
  const letCodeIn = await slowCode(page);
  await page.goto("/pickup", { waitUntil: "commit" });
  const box = page.getByRole("textbox", { name: /Code/ });
  await box.fill("ADD-00000");
  await box.press("Enter");
  letCodeIn();
  await expect(page.getByText("No item found for your branch")).toBeVisible();
  await expect(box).toHaveValue("ADD-00000");
});

test("Customers: a name typed before the page is ready stays @phone", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  const letCodeIn = await slowCode(page);
  await page.goto("/customers", { waitUntil: "commit" });
  const box = page.getByRole("textbox").first();
  await box.fill("Abebe");
  letCodeIn();
  await expect(page).toHaveURL(/q=Abebe/);
  await expect(box).toHaveValue("Abebe");
});
