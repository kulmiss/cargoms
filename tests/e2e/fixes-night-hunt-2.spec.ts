// Screens fixed in round 2 of the bug hunt, 26 Dec 2026 (see docs/DECISIONS.md).
import { test, expect } from "@playwright/test";
import { loginAs } from "./helpers";
import { PHONES, call, login, mustSave } from "../api/helpers";
import { testDb } from "../api/db";

test.skip(({ isMobile }) => isMobile, "The same code on a phone. One time is enough.");

test("two managers change one worker: the second save keeps the work of the first", async ({ browser }) => {
  const o = await login(PHONES.owner);
  const from = await testDb.branch.findFirstOrThrow({ where: { name: "Bole" } });
  const to = await testDb.branch.findFirstOrThrow({ where: { name: "Piassa" } });
  const role = await testDb.role.findFirstOrThrow({ where: { key: "counter_worker" } });
  const phone = `09${String(Date.now()).slice(-8)}`;
  const made = await call(o, "POST", "/users", {
    name: "Two Managers",
    phone,
    password: "Zebra-lamp-77",
    roleId: role.id,
    branchId: from.id,
  });
  const id = made.data.user.id as string;
  const page = await loginAs(browser, PHONES.owner);
  await page.goto(`/workers?open=${id}`);
  await page.getByRole("button", { name: "Change details" }).click();
  const form = page.getByRole("dialog", { name: "Change worker" });
  await form.getByLabel("Full name").fill("Two Managers New");
  // Another manager moves the worker while this window is open.
  expect((await call(o, "PATCH", `/users/${id}`, { branchId: to.id })).status).toBe(200);
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeHidden();
  const now = await testDb.user.findUniqueOrThrow({ where: { id } });
  expect(now).toMatchObject({ name: "Two Managers New", branchId: to.id, roleId: role.id });
  await call(o, "PATCH", `/users/${id}`, { active: false });
});

test("a branch asked for a supply that is off now: the Send window says so", async ({ browser }) => {
  const o = await login(PHONES.owner);
  const name = `Old tape ${Date.now()}`;
  const item = await call(o, "POST", "/supplies/items", { name, kind: "HAND", unit: "roll", lowAt: 0 });
  const other = await testDb.supplyItem.findFirstOrThrow({ where: { active: true, id: { not: item.data.item.id } } });
  const lines = [
    { itemId: item.data.item.id, qty: 7 },
    { itemId: other.id, qty: 3 },
  ];
  expect((await call(await login(PHONES.direManager), "POST", "/supplies/asks", { lines, note: name })).status).toBe(
    200,
  );
  await call(o, "PATCH", `/supplies/items/${item.data.item.id}`, { active: false });
  const page = await loginAs(browser, PHONES.owner);
  await page.goto("/supplies?tab=asks");
  await page.locator("tr", { hasText: name }).getByRole("button", { name: /send/i }).first().click();
  const win = page.getByRole("dialog");
  await expect(win.getByText(`7 ${name}`)).toBeVisible();
  await expect(win.getByLabel("Supply", { exact: true })).toHaveCount(1);
  await expect(win.getByLabel("How many", { exact: true })).toHaveValue("3");
  await win.getByRole("button", { name: "Send", exact: true }).click();
  await expect(win).toBeHidden();
});

test("take payment: the price changed while the window was open", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter), { payer: "RECEIVER" });
  const page = await loginAs(browser, PHONES.boleCounter);
  await page.goto(`/shipments?open=${s.id}`);
  await page.getByRole("button", { name: "Take payment" }).click();
  const win = page.getByRole("dialog", { name: "Take payment" });
  await expect(win.getByText("430 ETB")).toBeVisible();
  await win.getByLabel("How does the customer pay?").selectOption({ label: "Cash" });
  await testDb.shipment.update({ where: { id: s.id }, data: { total: 500, subtotal: 500 } });
  await win.getByRole("button", { name: "Save payment" }).click();
  await expect(page.getByText("The amount to pay changed. It is 500 ETB now.")).toBeVisible();
  await expect(win.getByText("500 ETB")).toBeVisible();
  expect(await testDb.payment.count({ where: { shipmentId: s.id } })).toBe(0);
  await win.getByRole("button", { name: "Save payment" }).click();
  await expect(win).toBeHidden();
  const paid = await testDb.payment.findFirstOrThrow({ where: { shipmentId: s.id } });
  expect(Number(paid.amount)).toBe(500);
});
