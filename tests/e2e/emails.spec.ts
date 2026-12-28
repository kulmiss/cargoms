// Emails: the page where the super admin sets them up, "My emails", and the address in the form of a worker.
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { testDb } from "../api/db";
import { inbox, startFakeEmail, stopFakeEmail } from "../api/fake-email";

const SUPER = "+251900000000";
const OWNER = "0911000001";
const COUNTER = "0911000011";

const clean = async () => {
  await testDb.setting.deleteMany({ where: { key: "email" } });
  await testDb.emailLog.deleteMany({});
  await testDb.user.updateMany({ data: { email: null, emailOff: [] } });
};
test.beforeAll(async () => {
  await clean();
  await startFakeEmail();
});
test.afterAll(async () => {
  await clean();
  await stopFakeEmail();
});

test("the super admin sets up Gmail, sends a test and sees it in the list @phone", async ({ browser }, info) => {
  await clean();
  const page = await loginAs(browser, SUPER, undefined, info.project.use);
  await page.goto("/settings?tab=email");
  await expect(page.getByText("Email is not set up yet")).toBeVisible();
  await page.locator("[data-field=from]").fill("reports@example.com");
  await page.locator("[data-field=password]").fill("abcd efgh ijkl mnop");
  await page.getByRole("button", { name: "Save email account" }).click();
  await expect(page.getByText("Email is not set up yet")).toBeHidden();
  await expect(page.locator("[data-field=password]")).toHaveValue("");
  await page.locator("[data-field=to]").fill("me@example.com");
  inbox.mode = "login";
  await page.getByRole("button", { name: "Send a test" }).click();
  await expect(page.getByText("Gmail does not accept this login").first()).toBeVisible();
  inbox.mode = "ok";
  await page.getByRole("button", { name: "Send a test" }).click();
  await expect(page.getByText("Look in the inbox")).toBeVisible();
  await expect(page.getByText("Sent", { exact: true })).toBeVisible();
  // Another email company: its own boxes, and it needs its own password.
  await page.locator("[data-field=provider]").selectOption("brevo");
  await expect(page.locator("[data-field=user]")).toBeVisible();
  await page.getByRole("button", { name: "Save email account" }).click();
  await expect(page.getByText(/type/i).first()).toBeVisible();
  // Nothing is wider than the screen.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("the owner does not see the email account, but picks the own emails @phone", async ({ browser }, info) => {
  await clean();
  const page = await loginAs(browser, OWNER, undefined, info.project.use);
  await page.goto("/settings?tab=email");
  await expect(page.getByRole("heading", { name: "Settings" }).first()).toBeVisible();
  await expect(page.getByText("Who sends your emails?")).toHaveCount(0);
  const open = async () => {
    await page.getByRole("button", { name: /My account/ }).click();
    await page.getByRole("button", { name: "My emails" }).click();
  };
  await open();
  const box = page.getByRole("dialog");
  await expect(box.getByText("Weekly report")).toBeVisible();
  await expect(box.getByText(/backup/i)).toHaveCount(0);
  await box.locator("[data-field=email]").fill("owner@example.com");
  await box.getByText("Weekly report").click();
  await box.getByRole("button", { name: "Save" }).click();
  await expect(box).toBeHidden();
  await open();
  await expect(box.locator("[data-field=email]")).toHaveValue("owner@example.com");
  await expect(box.getByRole("checkbox", { name: /Weekly report/ })).not.toBeChecked();
  await expect(box.getByRole("checkbox", { name: /Morning report/ })).toBeChecked();
});

test("a counter worker has no 'My emails' in the menu", async ({ browser }) => {
  const page = await loginAs(browser, COUNTER);
  await page.getByRole("button", { name: /My account/ }).click();
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
  await expect(page.getByRole("button", { name: "My emails" })).toHaveCount(0);
});

test("the form of a worker: a manager has an email box, a counter worker does not", async ({ browser }) => {
  const page = await loginAs(browser, OWNER);
  await page.goto("/workers");
  await page.getByRole("button", { name: "Add worker" }).click();
  const box = page.getByRole("dialog");
  const role = box.locator("[data-field=roleId]");
  await role.selectOption({ label: "Counter worker" });
  await expect(box.locator("[data-field=email]")).toHaveCount(0);
  await role.selectOption({ label: "Branch manager" });
  await expect(box.locator("[data-field=email]")).toBeVisible();
  await expect(box.getByText(/Gets by email: Morning report/)).toBeVisible();
});
