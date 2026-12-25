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
