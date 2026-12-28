import { rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { expect, test } from "./fixtures";
import { PASSWORD, PHONES } from "../api/helpers";
import { loginAs } from "./helpers";

// The page "Update and backup". The tests play the update helper: they write its answers.
const OUT = join(process.env.TEST_CONTROL_DIR ?? join(process.env.TMPDIR ?? tmpdir(), "cargoms-test-control"), "out");
const answer = (name: string, text: string) => writeFileSync(join(OUT, name), text);
const alive = () => answer("alive", String(Math.floor(Date.now() / 1000)));
const clean = () => {
  for (const f of ["alive", "version", "status", "news", "history", "closed"]) rmSync(join(OUT, f), { force: true });
};
test.beforeEach(clean);
test.afterAll(clean);

test("@phone the super admin sees what is new, and must type the password to update", async ({ browser }, info) => {
  answer("status", `state=idle\nat=${new Date().toISOString()}\n`); // the API tests before this one pressed the button
  const sa = await loginAs(browser, PHONES.superAdmin, PASSWORD, info.project.use);
  await sa.goto("/system");
  await expect(sa.getByText("The update helper does not run yet.")).toBeVisible();
  await expect(sa.getByText("bash update-helper.sh install")).toBeVisible();

  const [a, b] = ["a".repeat(40), "b".repeat(40)];
  alive();
  answer(
    "version",
    `current=${a}\ncurrentDate=2026-12-28T10:00:00Z\nnewest=${b}\nnewestDate=2026-12-28T12:00:00Z\ncheckedAt=2026-12-28T12:00:00Z\nproblem=\n`,
  );
  answer("news", `${b}\t2026-12-28T12:00:00Z\tA new button for the counter\n`);
  await sa.reload();
  await expect(sa.getByText("New version ready")).toBeVisible();
  await expect(sa.getByText("A new button for the counter")).toBeVisible();
  // Nothing is wider than the screen.
  expect(await sa.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await sa.getByRole("button", { name: "Update now" }).click();
  const win = sa.getByRole("dialog");
  await expect(win.getByRole("button", { name: "Update now" })).toBeDisabled();
  await win.getByLabel("Your login password").fill("not-my-password");
  await win.getByRole("button", { name: "Update now" }).click();
  await expect(sa.getByText("Your password is wrong.")).toBeVisible();
});

test("workers see 'Updating, please wait', and what they typed is still there after it", async ({ browser }) => {
  const w = await loginAs(browser, PHONES.boleCounter);
  await w.goto("/shipments/new");
  const phone = w.locator("[data-field='sender.phone']").first();
  await phone.fill("0911223344");
  answer("closed", "now");
  await w.waitForTimeout(1200);
  await w.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(w.getByRole("heading", { name: "Updating, please wait" })).toBeVisible({ timeout: 40_000 });
  rmSync(join(OUT, "closed"));
  await expect(w.getByRole("heading", { name: "Updating, please wait" })).toBeHidden({ timeout: 15_000 });
  await expect(phone).toHaveValue(/0?911\s?223\s?344/);
});

test("the owner does not see the page in the menu, and can not open it", async ({ browser }) => {
  const o = await loginAs(browser, PHONES.owner);
  await expect(o.getByRole("link", { name: "Landing page" })).toHaveCount(0);
  await expect(o.getByRole("link", { name: "Update and backup" })).toHaveCount(0);
  await o.goto("/system");
  await expect(o.getByText("You are not allowed to open this page.")).toBeVisible();
});
