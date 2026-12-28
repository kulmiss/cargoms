// Bugs found in the bug hunt of 27 Dec 2026, part 2 (see docs/DECISIONS.md).
import { afterAll, beforeAll, describe, it, expect } from "vitest";
import { PHONES, branch, call, login, mustSave, randomPhone, readyItem, shipment, sleep } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
});
afterAll(stopFakeTwilio);

/** The pickup branch asks to send it back, the owner says yes. */
async function goesBack(id: string) {
  const ask = await call(await login(PHONES.direManager), "POST", "/requests", {
    type: "RETURN",
    shipmentId: id,
    reason: "nobody came",
  });
  expect(ask.status).toBe(200);
  const yes = await call(await login(PHONES.owner), "POST", `/requests/${ask.data.request.id}`, { answer: "YES" });
  expect(yes.status, JSON.stringify(yes.data)).toBe(200);
  return testDb.shipment.findUniqueOrThrow({ where: { returnOfId: id }, include: { receiver: true } });
}

describe("a trip back whose place or phone is changed", () => {
  const messages = async (shipmentId: string) => {
    await sleep(700);
    return testDb.messageLog.findMany({ where: { shipmentId }, orderBy: { createdAt: "asc" } });
  };

  it("another pickup branch: only the sender hears it, with the words for an item that comes back", async () => {
    const trip = await goesBack((await readyItem()).id);
    expect(await messages(trip.id)).toHaveLength(1);
    const piassa = await branch("Piassa");
    const r = await call(await login(PHONES.direManager), "PATCH", `/shipments/${trip.id}`, {
      destBranchId: piassa.id,
    });
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    const all = await messages(trip.id);
    expect(all.map((m) => [m.kind, m.to])).toEqual([
      ["RETURN", trip.receiver.phone],
      ["RETURN", trip.receiver.phone],
    ]);
    expect(all[1].body).toContain("Piassa");
  });

  it("another phone: the new phone hears that the item comes back", async () => {
    const trip = await goesBack((await readyItem()).id);
    const phone = randomPhone("+2519");
    const r = await call(await login(PHONES.direManager), "PATCH", `/shipments/${trip.id}`, {
      receiver: { phone, name: "Test Sender" },
    });
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect((await messages(trip.id)).map((m) => [m.kind, m.to])).toEqual([
      ["RETURN", trip.receiver.phone],
      ["RETURN", phone],
    ]);
  });
});

describe("profit report", () => {
  const row = async () => {
    const r = await call(await login(PHONES.owner), "GET", "/reports/profit");
    expect(r.status).toBe(200);
    return Number(
      (r.data.rows as { _total?: boolean; currency: string; income: number }[]).find(
        (x) => x._total && x.currency === "ETB",
      )?.income,
    );
  };

  it("a returned item that nobody paid is not income", async () => {
    const before = await row();
    const s = await readyItem({ payer: "RECEIVER" });
    const { total, vat } = await shipment(s.id);
    expect(await row()).toBeCloseTo(before + total - vat, 2); // it will be paid at pick up
    await goesBack(s.id);
    expect(await row()).toBeCloseTo(before, 2);
  });

  it("a returned item that was paid is still income", async () => {
    const before = await row();
    const s = await readyItem();
    const { total, vat } = await shipment(s.id);
    await goesBack(s.id);
    expect(await row()).toBeCloseTo(before + total - vat, 2);
  });

  it("an item with a refund is not income", async () => {
    const before = await row();
    const s = await readyItem();
    const ask = await call(await login(PHONES.boleManager), "POST", "/requests", {
      type: "REFUND",
      shipmentId: s.id,
      reason: "not delivered",
    });
    expect(ask.status, JSON.stringify(ask.data)).toBe(200);
    const yes = await call(await login(PHONES.owner), "POST", `/requests/${ask.data.request.id}`, { answer: "YES" });
    expect(yes.status, JSON.stringify(yes.data)).toBe(200);
    expect(await row()).toBeCloseTo(before, 2);
  });
});

describe("small things", () => {
  it("Loyalty saved without a change writes nothing in the Activity Log", async () => {
    const o = await login(PHONES.owner);
    const { loyalty } = (await call(o, "GET", "/settings")).data.settings;
    const save = () => call(o, "PATCH", "/settings", { loyalty });
    const logs = () => testDb.activityLog.count({ where: { action: "settings.update", entityId: "loyalty" } });
    expect((await save()).status).toBe(200);
    const before = await logs();
    expect((await save()).status).toBe(200);
    expect(await logs()).toBe(before);
  });

  it("the phone length of a country changed: the name on an old item can still be put right", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    const old = await shipment(s.id);
    const country = await testDb.country.findFirstOrThrow({ where: { phoneCode: "+251" } });
    await testDb.country.update({ where: { id: country.id }, data: { phoneLength: 10, phoneLengthMax: 11 } });
    try {
      const r = await call(await login(PHONES.boleCounter), "PATCH", `/shipments/${s.id}`, {
        receiver: { phone: old.receiver.phone, name: "Right Name" },
      });
      expect(r.status, JSON.stringify(r.data)).toBe(200);
      expect((await shipment(s.id)).receiver.name).toBe("Right Name");
    } finally {
      await testDb.country.update({
        where: { id: country.id },
        data: { phoneLength: country.phoneLength, phoneLengthMax: country.phoneLengthMax },
      });
    }
  });
});
