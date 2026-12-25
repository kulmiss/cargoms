import { expect, test } from "@playwright/test";
import { call, login, PHONES } from "../api/helpers";
import { loginAs } from "./helpers";

test.afterAll(async () => {
  await call(await login(PHONES.superAdmin), "PATCH", "/settings", {
    decoration: { on: false, event: "ramadan", until: "" },
  });
});

test("Settings > Decorations: the super admin turns an event on and off, the owner does not see it", async ({
  browser,
}) => {
  const sa = await loginAs(browser, PHONES.superAdmin);
  await sa.goto("/settings?tab=decorations");
  await expect(sa.getByText("Now OFF. The system has its normal look.")).toBeVisible();
  await sa.getByRole("switch", { name: "Show the decoration" }).click();
  await sa.getByRole("radio", { name: "New Year (1 January)" }).check();
  await sa.locator("[data-field=until]").fill("2099-01-03");
  await sa.getByRole("button", { name: "Save decorations" }).click();
  await expect(
    sa.getByText("Now ON: New Year (1 January). The last day is 3 Jan 2099.", { exact: false }),
  ).toBeVisible();
  // Another tab opens at once: everything is saved.
  await sa.getByRole("button", { name: "Login safety" }).click();
  await expect(sa.getByText("Wrong passwords before the account is locked")).toBeVisible();
  await sa.getByRole("button", { name: "Decorations" }).click();
  // A change that is not saved asks first.
  await sa.getByRole("radio", { name: "Mawlid" }).check();
  await sa.getByRole("button", { name: "Login safety" }).click();
  await expect(sa.getByText("Your changes are not saved.")).toBeVisible();

  const owner = await loginAs(browser, PHONES.owner);
  await owner.goto("/settings?tab=decorations");
  await expect(owner.getByRole("button", { name: "Login safety" })).toBeVisible();
  await expect(owner.getByRole("button", { name: "Decorations" })).toHaveCount(0);
  await expect(owner.getByRole("button", { name: "Save decorations" })).toHaveCount(0);
});

test("the decoration shows on the staff pages, the login page and the public website, and goes away when it is off", async ({
  browser,
  page,
}) => {
  const sa = await login(PHONES.superAdmin);
  const set = (on: boolean, until = "") =>
    call(sa, "PATCH", "/settings", { decoration: { on, event: "ramadan", until } });
  const art = page.locator("[data-decoration=ramadan]:visible");
  const greeting = page.getByText("Ramadan Mubarak").filter({ visible: true });
  expect((await set(true)).status).toBe(200);
  const worker = await loginAs(browser, PHONES.boleCounter);
  await worker.goto("/");
  await expect(worker.getByTestId("greeting")).toHaveText("Ramadan Mubarak");
  await expect(worker.locator("header [data-decoration=ramadan]:visible")).toHaveCount(1);
  for (const path of ["/login", "/welcome"]) {
    await page.goto(path);
    await expect(art.first()).toBeVisible();
    await expect(greeting).toHaveCount(1);
  }
  expect((await set(false)).status).toBe(200);
  for (const path of ["/login", "/welcome"]) {
    await page.goto(path);
    await expect(page.locator("[data-decoration]")).toHaveCount(0);
    await expect(page.getByText("Ramadan Mubarak")).toHaveCount(0);
  }
  await worker.reload();
  await expect(worker.getByRole("heading", { name: "Hello" })).toBeVisible();
  await expect(worker.locator("[data-decoration]")).toHaveCount(0);
});

test("the decoration never covers the big words on the website", async ({ page }) => {
  const sa = await login(PHONES.superAdmin);
  await call(sa, "PATCH", "/settings", { decoration: { on: true, event: "ramadan", until: "" } });
  await page.goto("/welcome");
  for (const width of [360, 768, 1280, 1339, 1340, 1366, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    const covered = await page.evaluate(() => {
      const words = document.createRange();
      words.selectNodeContents(document.querySelector(".hero h1")!);
      const w = words.getBoundingClientRect();
      return [...document.querySelectorAll(".deco")]
        .map((d) => d.getBoundingClientRect())
        .some((d) => d.width > 0 && d.left < w.right && d.right > w.left && d.top < w.bottom && d.bottom > w.top);
    });
    expect(covered, `screen ${width}`).toBe(false);
  }
});
