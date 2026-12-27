// How long an item is late: the late check saves when the normal time of the route ended.
import { describe, expect, it } from "vitest";
import { BASE, PHONES, call, login, mustSave, shipment } from "./helpers";
import { testDb } from "./db";

const lateCheck = async () => {
  const r = await fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
  expect(r.status).toBe(200);
};
const get = (id: string) => testDb.shipment.findUniqueOrThrow({ where: { id } });

describe("how long an item is late", () => {
  it("is counted from the end of the normal time, also for items that were late before, and it does not change", async () => {
    const c = await login(PHONES.boleCounter);
    const [fresh, before, onTime] = [await mustSave(c), await mustSave(c), await mustSave(c)];
    const createdAt = new Date(Date.now() - 40 * 864e5);
    await testDb.shipment.update({ where: { id: fresh.id }, data: { createdAt } });
    // This one got its label before the late time was added.
    await testDb.shipment.update({ where: { id: before.id }, data: { createdAt, lateAlertAt: new Date() } });
    await lateCheck();
    const a = await get(fresh.id);
    expect(a.lateAlertAt).not.toBeNull();
    expect(a.normalEndAt!.getTime()).toBeGreaterThan(createdAt.getTime());
    expect(a.normalEndAt!.getTime()).toBeLessThan(Date.now());
    expect((await get(before.id)).normalEndAt).toEqual(a.normalEndAt); // the same route and the same start
    expect((await get(onTime.id)).normalEndAt).toBeNull();

    await lateCheck();
    expect((await get(fresh.id)).normalEndAt).toEqual(a.normalEndAt);

    // The screens get it: the shipment window and the list.
    expect((await shipment(fresh.id)).normalEndAt).toBe(a.normalEndAt!.toISOString());
    const list = (await call(c, "GET", `/shipments?status=LATE&q=${fresh.code}`)).data.shipments;
    expect(list[0].normalEndAt).toBe(a.normalEndAt!.toISOString());
  });
});
