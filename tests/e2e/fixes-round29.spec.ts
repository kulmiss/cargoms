// Bug fixes found in the screens in round 29 (each role tested from start to end).
// Each test failed BEFORE its fix. The code in each test name (like R29-3) is the bug-hunt round and bug number.
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { login, call, PHONES } from "../api/helpers";

test("R29-3 Settings > Rules: an empty 'Auto logout' box is not saved as 0 (never log out)", async ({ browser }) => {
  const o = await login(PHONES.owner);
  const before = (await call(o, "GET", "/settings")).data.settings.idleLogoutMinutes;
  const page = await loginAs(browser, "0911000001");
  await page.goto("/settings");
  await page.getByRole("button", { name: "Rules", exact: true }).click();
  await page.getByRole("spinbutton", { name: "Auto logout after (minutes)" }).fill("");
  await page.getByRole("button", { name: "Save rules" }).click();
  await expect(page.getByText(/Auto logout: please type a number of minutes/)).toBeVisible();
  expect((await call(o, "GET", "/settings")).data.settings.idleLogoutMinutes).toBe(before);
});
