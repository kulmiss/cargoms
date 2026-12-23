// Bugs found in the bug hunt of 22 Dec 2026.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { BASE, call, login, PHONES, mustSave, payType, readyItem, sendToAirport, shipment } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
});
afterAll(stopFakeTwilio);

const cron = () => fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
const feature = async (key: string, enabled: boolean) =>
  expect(
    (await call(await login(PHONES.superAdmin), "POST", "/features", { key, enabled, confirm: true })).status,
  ).toBe(200);
const notPickedUp = (shipmentId: string) =>
  testDb.ownerRequest.create({
    data: {
      type: "NOT_PICKED_UP",
      shipmentId,
      branchId: "x",
      reason: "Not picked up after 7 days.",
      askedById: "system",
      askedByName: "System",
    },
  });

describe("Cancel a paid item while 'Refunds and returns' is off", () => {
  it("the refund question is still made, so the money is not forgotten", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    await feature("requests", false);
    try {
      const r = await call(await login(PHONES.boleManager), "POST", `/shipments/${s.id}/cancel`, {
        reason: "customer changed plan",
      });
      expect(r.data).toMatchObject({ ok: true, refundAsked: true });
      expect(await testDb.ownerRequest.count({ where: { shipmentId: s.id, type: "REFUND", status: "WAITING" } })).toBe(
        1,
      );
    } finally {
      await feature("requests", true);
    }
  });
});

describe("The 'Not picked up' question", () => {
  it("closes when the item is picked up", async () => {
    const s = await readyItem();
    const q = await notPickedUp(s.id);
    const r = await call(await login(PHONES.direCounter), "POST", `/shipments/${s.id}/pickup`, {
      idChecked: true,
      who: "receiver",
    });
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect(await testDb.ownerRequest.findUnique({ where: { id: q.id } })).toMatchObject({
      status: "YES",
      decision: null,
      answeredBy: "System",
    });
    expect((await shipment(s.id)).status).toBe("PICKED_UP");
  });
  it("an old open question about an item that is gone is closed by the job", async () => {
    process.env.DATABASE_URL ??=
      process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/cargoms_test";
    const { markNotPickedUp } = await import("../../src/modules/pickup-jobs");
    const [gone, here] = [await readyItem(), await readyItem()];
    await testDb.shipment.update({ where: { id: gone.id }, data: { status: "PICKED_UP" } });
    const [a, b] = [await notPickedUp(gone.id), await notPickedUp(here.id)];
    await markNotPickedUp();
    expect((await testDb.ownerRequest.findUnique({ where: { id: a.id } }))?.status).toBe("YES");
    expect((await testDb.ownerRequest.findUnique({ where: { id: b.id } }))?.status).toBe("WAITING");
    await testDb.ownerRequest.delete({ where: { id: b.id } });
  });
});

describe("Change all prices", () => {
  it("makes a Watchdog alert, like a change of one price", async () => {
    const log = await testDb.activityLog.create({
      data: { userName: "Bug Hunt", action: "price.change_all", entity: "route", summary: "Raised 5 price(s) by 5%" },
    });
    await cron();
    expect(await testDb.alert.count({ where: { key: `wd:price:${log.id}` } })).toBe(1);
  });
});

describe("Daily summary when Telegram does not answer", () => {
  it("tries again on the next run", async () => {
    const o = await login(PHONES.owner);
    const mine = () => fake.telegram.filter((t) => t.text.includes("New items:"));
    await testDb.setting.deleteMany({ where: { key: "_dailySummarySent" } });
    fake.telegram.length = 0;
    expect((await call(o, "PATCH", "/settings", { dailySummary: { on: true, hour: 0 } })).status).toBe(200);
    try {
      fake.mode = "down";
      await cron();
      expect(mine()).toHaveLength(0);
      fake.mode = "ok";
      await cron();
      await cron();
      expect(mine()).toHaveLength(2); // one time, for each of the 2 people
    } finally {
      fake.mode = "ok";
      await call(o, "PATCH", "/settings", { dailySummary: { on: false, hour: 20 } });
      await testDb.setting.deleteMany({ where: { key: "_dailySummarySent" } });
    }
  });
});

describe("A country that is turned off", () => {
  it("does not show on the public Branches page", async () => {
    const c = (await testDb.country.findFirst({
      where: { cities: { some: { branches: { some: { active: true } } } } },
    }))!;
    const b = (await testDb.branch.findFirst({ where: { active: true, city: { active: true, countryId: c.id } } }))!;
    const html = async () => (await fetch(`${BASE}/branches`)).text();
    expect(await html()).toContain(b.name);
    await testDb.country.update({ where: { id: c.id }, data: { active: false } });
    try {
      expect(await html()).not.toContain(b.name);
    } finally {
      await testDb.country.update({ where: { id: c.id }, data: { active: true } });
    }
  });
});

describe("Checks from a hidden browser tab", () => {
  it("do not count as work, so the auto logout still works", async () => {
    const t = await login(PHONES.direCounter);
    const { hashToken } = await import("../../src/lib/auth");
    const where = { tokenHash: hashToken(t) };
    const old = new Date(Date.now() - 10 * 60_000);
    await testDb.session.update({ where, data: { lastSeenAt: old } });
    await new Promise((r) => setTimeout(r, 4500)); // the server remembers a login for 4 seconds
    expect((await call(t, "GET", "/incoming/ids", undefined, { "x-background": "1" })).status).toBe(200);
    expect((await testDb.session.findUnique({ where }))?.lastSeenAt).toEqual(old);
    await new Promise((r) => setTimeout(r, 4500));
    await call(t, "GET", "/incoming/ids");
    expect((await testDb.session.findUnique({ where }))!.lastSeenAt.getTime()).toBeGreaterThan(old.getTime());
  });
});

describe("An item that must go back to the sender", () => {
  it("takes no payment while it is on the way", async () => {
    const s = await mustSave(await login(PHONES.boleCounter), { payer: "RECEIVER" });
    await sendToAirport([s.id]);
    const d = await login(PHONES.direManager);
    const rq = await call(d, "POST", "/requests", { type: "RETURN", shipmentId: s.id, reason: "wrong address" });
    expect(rq.status, JSON.stringify(rq.data)).toBe(200);
    const yes = await call(await login(PHONES.owner), "POST", `/requests/${rq.data.request.id}`, { answer: "YES" });
    expect(yes.status, JSON.stringify(yes.data)).toBe(200);
    expect((await shipment(s.id)).decision).toBe("RETURN");
    const pay = await call(d, "POST", `/shipments/${s.id}/pay`, { paymentTypeId: (await payType("Cash")).id });
    expect(pay.status).toBe(400);
    expect(pay.data.error).toMatch(/must go back/);
    expect(await testDb.payment.count({ where: { shipmentId: s.id } })).toBe(0);
  });
});
