// Screens fixed in the bug hunt of 30 Dec 2026 (see docs/DECISIONS.md).
import { test, expect } from "@playwright/test";
import { loginAs } from "./helpers";
import { PHONES, login, mustSave } from "../api/helpers";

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
