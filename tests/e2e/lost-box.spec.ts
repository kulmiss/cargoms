// A lost box in a real browser: the manager marks it, the counter gives out the other box,
// the owner decides the money, and "Past checks" shows the days that nobody confirmed.
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { call, login, mustSave, scanIn, sendToAirport, PHONES } from "../api/helpers";
import { testDb } from "../api/db";

test("a lost box: mark it, give out the other box, and decide the money @phone", async ({ browser }) => {
  await call(await login(PHONES.superAdmin), "POST", "/features", { key: "damage", enabled: true, confirm: true });
  const s = await mustSave(await login(PHONES.boleCounter), { boxes: 2 });
  await sendToAirport([s.id]);
  await scanIn(s.code, 1);
  const m = await loginAs(browser, PHONES.direManager);
  await m.goto(`/shipments?open=${s.id}`);
  await expect(m.getByRole("button", { name: `Lost: ${s.code}-1` })).toHaveCount(0); // this box is here
  await m.getByRole("button", { name: `Lost: ${s.code}-2` }).click();
  await m.getByRole("button", { name: "Yes, it is lost" }).click();
  await expect(m.getByText("Please write what the airline said.")).toBeVisible();
  await m.getByRole("textbox", { name: "What did the airline say?" }).fill("Not in the plane, not found");
  await m.getByRole("button", { name: "Yes, it is lost" }).click();
  await expect(m.getByText("The other boxes are ready to pick up.")).toBeVisible();
  await expect(m.getByText("Lost", { exact: true }).first()).toBeVisible();

  await m.goto(`/pickup?code=${s.code}`);
  await expect(m.getByText(`Box ${s.code}-2 is lost.`)).toBeVisible();
  await expect(m.getByText("Give the other 1 box.")).toBeVisible();

  const o = await loginAs(browser, PHONES.owner);
  const q = await testDb.damageReport.findFirstOrThrow({ where: { shipmentId: s.id } });
  await o.goto(`/damage?answer=${q.id}`);
  await expect(o.getByRole("heading", { name: `Lost box: ${s.code}` })).toBeVisible();
  await expect(o.getByRole("radio", { name: "Fix it" })).toHaveCount(0);
  await o.getByRole("radio", { name: "No action" }).click();
  await o.getByRole("button", { name: "Save answer" }).click();
  await expect(o.getByText("Answer saved. The branch was told.")).toBeVisible();
});

test("Past checks shows the days that nobody confirmed, and opens the day", async ({ browser }) => {
  const pay = await testDb.payment.findFirstOrThrow({ where: { amount: { gt: 0 } }, include: { shipment: true } });
  const { id: _id, at: _at, shipment: _s, ...copy } = pay;
  const day = new Date(Date.now() - 41 * 864e5).toISOString().slice(0, 10);
  const extra = await testDb.payment.create({ data: { ...copy, amount: 100, dayKey: day } });
  try {
    await testDb.moneyCheck.deleteMany({ where: { branchId: pay.branchId, dayKey: day } });
    const o = await loginAs(browser, PHONES.owner);
    await o.goto("/money-check");
    await o.getByRole("button", { name: "Past checks" }).click();
    const list = o.getByRole("region", { name: "Not confirmed" });
    await expect(list).toBeVisible();
    const more = list.getByRole("button", { name: /^Show all/ });
    if (await more.isVisible()) await more.click();
    await list.getByRole("button").last().click(); // the oldest day
    await expect(o.getByLabel("Day")).toHaveValue(day);
  } finally {
    await testDb.payment.delete({ where: { id: extra.id } });
  }
});
