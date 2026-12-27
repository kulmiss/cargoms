// Screen bugs found in the deep bug hunt of 27 Dec 2026 (see docs/DECISIONS.md).
import { test, expect } from "./fixtures";
import { loginAs, PASSWORD } from "./helpers";
import { testDb } from "../api/db";
import { PHONES, branch, call, login, mustSave } from "../api/helpers";

test("my trips: only what the driver changed is sent, so a newer number of the branch stays", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter));
  const driver = (await call(await login(PHONES.boleDriver), "GET", "/auth/me")).data.user;
  const made = await call(await login(PHONES.boleManager), "POST", "/batches", {
    toCityId: (await branch("Dire Dawa Center")).cityId,
    flightNumber: "ET 100",
    shipmentIds: [s.id],
    driverOutId: driver.id,
  });
  const { id, code } = made.data.batch as { id: string; code: string };
  await testDb.batch.update({ where: { id }, data: { awbNumber: "071-11111111" } });

  const p = await loginAs(browser, "0911000060");
  await p.goto("/trips");
  const trip = p.locator("div.card").filter({ hasText: code });
  await trip.getByRole("button", { name: "change", exact: true }).click();
  await expect(trip.getByLabel("Air waybill number")).toHaveValue("071-11111111");
  // While the form is open, the branch puts the number and the flight right.
  await testDb.batch.update({ where: { id }, data: { awbNumber: "071-22222222", flightNumber: "ET 200" } });
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(trip.getByText("ET 200").first()).toBeVisible({ timeout: 40_000 });
  await trip.getByRole("button", { name: "Save", exact: true }).click();
  await expect(trip.getByLabel("Air waybill number")).toBeHidden();
  expect(await testDb.batch.findUniqueOrThrow({ where: { id } })).toMatchObject({
    awbNumber: "071-22222222",
    flightNumber: "ET 200",
  });
});

test("activity log: 'Driver reports' can be picked", async ({ browser }) => {
  const p = await loginAs(browser, "0911000001");
  await p.goto("/activity");
  await p.getByRole("button", { name: "Filter" }).click();
  const asked = p.waitForRequest((r) => r.url().includes("action=driver"));
  await p.getByLabel("Action", { exact: true }).selectOption({ label: "Driver reports" });
  expect((await (await asked).response())!.status()).toBe(200);
});

test("login: the page to open is there two times in the address: the first one opens", async ({ browser }) => {
  const p = await (await browser.newContext()).newPage();
  await p.goto("/login?next=/pickup&next=/scan");
  await p.getByPlaceholder("0911 223 344").fill("0911000011");
  await p.locator("input[type=password]").fill(PASSWORD);
  await p.getByRole("button", { name: "Log in", exact: true }).click();
  await p.waitForURL("**/pickup");
});
