// Screens fixed in the bug hunt of 30 Dec 2026 (see docs/DECISIONS.md).
import { test, expect } from "@playwright/test";
import { loginAs } from "./helpers";
import { PHONES, call, login, mustSave, readyItem } from "../api/helpers";
import { testDb } from "../api/db";

test.skip(({ isMobile }) => isMobile, "The same code on a phone. One time is enough.");

test("only the sending branch sees the buttons to change or cancel an item", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter)); // from Bole to Dire Dawa
  const change = { name: "Change", exact: true };
  const cancel = { name: "Cancel shipment" };
  const pickup = await loginAs(browser, PHONES.direManager);
  await pickup.goto(`/shipments?open=${s.id}`);
  await expect(pickup.getByRole("button", { name: "Ask for refund or return" })).toBeVisible();
  await expect(pickup.getByRole("button", change)).toHaveCount(0);
  await expect(pickup.getByRole("button", cancel)).toHaveCount(0);
  const sending = await loginAs(browser, PHONES.boleManager);
  await sending.goto(`/shipments?open=${s.id}`);
  await expect(sending.getByRole("button", change)).toBeVisible();
  await expect(sending.getByRole("button", cancel)).toBeVisible();
});

test("a refund that a coworker answered first goes out of the list", async ({ browser }) => {
  const m = await login(PHONES.boleManager);
  const s = await mustSave(m);
  const ask = await call(m, "POST", "/requests", { type: "REFUND", shipmentId: s.id, reason: "Customer asked" });
  expect(ask.status).toBe(200);
  const page = await loginAs(browser, PHONES.owner);
  await page.goto(`/requests?q=${s.code}`);
  const row = page.locator("tr", { hasText: s.code });
  await row.getByRole("button", { name: "Answer", exact: true }).click();
  // A coworker is faster.
  const { id } = await testDb.ownerRequest.findFirstOrThrow({ where: { shipmentId: s.id } });
  expect((await call(await login(PHONES.owner), "POST", `/requests/${id}`, { answer: "NO", note: "" })).status).toBe(
    200,
  );
  const box = page.getByRole("dialog", { name: `Refund: ${s.code}` });
  await box.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.getByText("This was already answered.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row).toHaveCount(0);
});

test("the refund window says that the customer already has the item", async ({ browser }) => {
  const s = await readyItem();
  const m = await login(PHONES.boleManager);
  const ask = await call(m, "POST", "/requests", { type: "REFUND", shipmentId: s.id, reason: "It came late" });
  const page = await loginAs(browser, PHONES.owner);
  const box = page.getByRole("dialog", { name: `Refund: ${s.code}` });
  const words = box.getByText("The customer already picked up this item.");
  await page.goto(`/requests?answer=${ask.data.request.id}`);
  await expect(box.getByText("It came late")).toBeVisible();
  await expect(words).toHaveCount(0);
  const given = { idChecked: true, who: "receiver" };
  expect((await call(await login(PHONES.direCounter), "POST", `/shipments/${s.id}/pickup`, given)).status).toBe(200);
  await page.goto(`/requests?answer=${ask.data.request.id}`);
  await expect(words).toBeVisible();
});
