// The red label says how long an item is late, in the shipment window, the list and on the cards.
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { call, login, mustSave, sendToAirport, PHONES } from "../api/helpers";
import { testDb } from "../api/db";

test("a late item says how many days and hours, and an item with all boxes lost says Lost @phone", async ({
  browser,
}) => {
  const c = await login(PHONES.boleCounter);
  const late = await mustSave(c);
  const lost = await mustSave(c);
  await sendToAirport([late.id, lost.id]);
  const normalEndAt = new Date(Date.now() - 76.5 * 36e5); // 3 days and 4 hours (and a half) ago
  await testDb.shipment.updateMany({
    where: { id: { in: [late.id, lost.id] } },
    data: { lateAlertAt: new Date(), normalEndAt },
  });
  const r = await call(await login(PHONES.direManager), "POST", `/shipments/${lost.id}/lost`, {
    box: 1,
    lost: true,
    note: "the airline lost it",
  });
  expect(r.data.allLost).toBe(true);

  const p = await loginAs(browser, PHONES.boleManager);
  const phone = p.viewportSize()!.width < 640;
  await p.goto(`/shipments?open=${late.id}`);
  const label = p.getByRole("dialog").getByText(phone ? "3d 4h late" : "3 days 4 hours late", { exact: true });
  await expect(label).toBeVisible();
  await p.goto(`/shipments?open=${lost.id}`);
  await expect(p.getByRole("dialog").getByText("Lost", { exact: true }).first()).toBeVisible();
  await expect(p.getByRole("dialog").getByText("late", { exact: false })).toHaveCount(0);

  await p.goto(`/shipments?q=${late.code}`);
  await expect(p.getByText("3d 4h late").filter({ visible: true }).first()).toBeVisible();
});
