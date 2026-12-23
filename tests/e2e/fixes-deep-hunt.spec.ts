// Bugs found in the deep bug hunt of 23 Dec 2026, checked on the real screens (see docs/DECISIONS.md).
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { BASE, login, call, PHONES, branch, mustSave, readyItem, sendToAirport, scanIn } from "../api/helpers";
import { testDb } from "../api/db";

test("F3 the owner changes a price while the new item form is open: the worker sees the new price first", async ({
  browser,
}) => {
  const o = await login(PHONES.owner);
  const from = (await branch("Bole")).cityId;
  const to = (await branch("Dire Dawa Center")).cityId;
  const page = await loginAs(browser, "0911000011");
  await page.goto("/shipments/new");
  await page.getByRole("combobox", { name: "Pickup city" }).selectOption({ label: "Dire Dawa (DIR)" });
  await page
    .getByRole("combobox", { name: "Pickup branch" })
    .selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  const tel = page.locator("input[inputmode=tel]");
  await tel.nth(0).fill("0912345633");
  await tel.nth(1).fill("0912345644");
  await page.getByLabel("Full name").nth(0).fill("Price Sender");
  await page.getByLabel("Full name").nth(1).fill("Price Receiver");
  await page.getByPlaceholder(/What is inside/).fill("Clothes");
  await page.getByPlaceholder(/Weight kg/).fill("2");
  await page.getByPlaceholder("Value (what it is worth)").fill("100");

  // Now the owner makes every price on this route 7 birr more. The form still shows the old price.
  const old = (await call(o, "GET", `/prices?from=${from}&to=${to}`)).data.prices as Record<
    string,
    Record<string, number>
  >;
  const items = (plus: number) =>
    Object.entries(old).flatMap(([categoryId, byMoney]) =>
      Object.entries(byMoney)
        .filter(([currency]) => currency === "ETB")
        .map(([currency, amount]) => ({ categoryId, currency, amount: amount + plus })),
    );
  expect((await call(o, "PUT", "/prices", { fromCityId: from, toCityId: to, items: items(7) })).status).toBe(200);
  try {
    const saved: number[] = [];
    page.on("response", (r) => {
      if (r.request().method() === "POST" && r.url().endsWith("/api/v1/shipments")) saved.push(r.status());
    });
    await page.keyboard.press("Control+Enter");
    await expect(page.getByText(/The price is now .* ETB\. Please check the new price and save again\./)).toBeVisible();
    expect(saved).toEqual([409]);
    // The form loads the new price by itself. The second Save works.
    await expect
      .poll(
        async () => {
          await page.keyboard.press("Control+Enter");
          await page.waitForTimeout(700);
          return saved.at(-1);
        },
        { timeout: 20_000 },
      )
      .toBe(200);
    await expect(page.getByText("Shipment saved")).toBeVisible();
  } finally {
    expect((await call(o, "PUT", "/prices", { fromCityId: from, toCityId: to, items: items(0) })).status).toBe(200);
  }
});

test("F2 money check: money given back shows a hint, and the minus number makes the line OK", async ({ browser }) => {
  // A NEW manager, only for this test. With the demo manager the test failed on GitHub: other money under his
  // name on the same day (demo data, other tests) made his line not a minus any more.
  const o = await login(PHONES.owner);
  const roles = (await call(o, "GET", "/roles")).data.roles as { id: string; key: string }[];
  const phone = "+2519" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const made = await call(o, "POST", "/users", {
    name: "Minus Line Manager",
    phone,
    password: "demo1234",
    roleId: roles.find((r) => r.key === "branch_manager")!.id,
    branchId: (await branch("Dire Dawa Center")).id,
  });
  expect(made.status).toBe(200);
  const m = await login(phone);
  const s = await mustSave(await login(PHONES.direCounter), { to: "Bole" });
  await testDb.payment.updateMany({ where: { shipmentId: s.id }, data: { dayKey: "2026-12-01" } });
  const ask = await call(m, "POST", "/requests", { type: "REFUND", shipmentId: s.id, reason: "Customer asked" });
  expect(
    (await call(await login(PHONES.owner), "POST", `/requests/${ask.data.request.id}`, { answer: "YES" })).status,
  ).toBe(200);
  const me = (await call(m, "GET", "/auth/me")).data.user.id as string;
  const line = (await call(m, "GET", "/money-check")).data.lines.find(
    (l: { userId: string; expected: number }) => l.userId === me && l.expected < 0,
  );

  const page = await loginAs(browser, "0911000020");
  await page.goto("/money-check");
  const hint = page
    .getByTestId("minus-hint")
    .filter({ hasText: `Type it with a minus: ${line.expected}` })
    .first();
  await expect(hint).toBeVisible();
  const row = hint.locator("xpath=../..");
  await row.locator("input").fill(String(line.expected));
  await expect(row.getByText("OK", { exact: true })).toBeVisible();
});

test("F4 a trip back that nobody picks up: the owner cannot press 'Return it'", async ({ browser }) => {
  const s = await readyItem();
  const ask = await call(await login(PHONES.direManager), "POST", "/requests", {
    type: "RETURN",
    shipmentId: s.id,
    reason: "Receiver said no",
  });
  expect(
    (await call(await login(PHONES.owner), "POST", `/requests/${ask.data.request.id}`, { answer: "YES" })).status,
  ).toBe(200);
  const trip = (await testDb.shipment.findUnique({ where: { returnOfId: s.id } }))!;
  await sendToAirport([trip.id], "Bole", PHONES.direManager);
  await scanIn(trip.code, 1, PHONES.boleCounter);
  await testDb.shipment.update({ where: { id: trip.id }, data: { readyAt: new Date(Date.now() - 40 * 864e5) } });
  await fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });

  const page = await loginAs(browser, "0911000001");
  await page.goto("/requests");
  const row = page.locator("tr", { hasText: trip.code }).filter({ hasText: "Answer" }).first();
  await row.getByRole("button", { name: "Answer" }).click();
  await expect(page.getByTestId("trip-back-note")).toBeVisible();
  await expect(page.getByRole("button", { name: "Keep it at the branch" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Return it" })).toHaveCount(0);
});
