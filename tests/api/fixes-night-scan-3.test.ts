// Bugs found in the full scan of the code on 26 Dec 2026 (see docs/DECISIONS.md, "Third night scan").
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PHONES, branch, call, login, mustSave, payType, readyItem, scanIn, sendToAirport, shipment } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
});
afterAll(stopFakeTwilio);

const mark = async (id: string, box: number) =>
  call(await login(PHONES.direManager), "POST", `/shipments/${id}/lost`, { box, lost: true, note: "airline lost it" });
const scan = async (text: string, step = "BRANCH_IN", phone = PHONES.direCounter) =>
  call(await login(phone), "POST", "/scan", { text, step });
const flying = async (boxes: number) => {
  const s = await mustSave(await login(PHONES.boleCounter), { boxes });
  return { ...s, batchId: (await sendToAirport([s.id])).id };
};
/** Two boxes, box 2 is lost, and the item goes back to the sender: only box 1 is in the trip back. */
async function goesBackWithoutBox2() {
  const s = await flying(2);
  await scanIn(s.code, 1);
  const ask = await call(await login(PHONES.direManager), "POST", "/requests", {
    type: "RETURN",
    shipmentId: s.id,
    reason: "the receiver does not want it",
  });
  await call(await login(PHONES.owner), "POST", `/requests/${ask.data.request.id}`, { answer: "YES" });
  expect((await mark(s.id, 2)).data.goesBack).toBeTruthy();
  const trip = await testDb.shipment.findUniqueOrThrow({ where: { returnOfId: s.id } });
  return { s, trip };
}
const boxesOf = (shipmentId: string) => testDb.box.findMany({ where: { shipmentId }, orderBy: { number: "asc" } });
const lostReport = (shipmentId: string) => testDb.damageReport.findFirstOrThrow({ where: { shipmentId, lost: true } });

describe("1 a driver's trip with a lost box", () => {
  it("is done when the other boxes are collected, and does not count the lost box", async () => {
    const s = await flying(2);
    const driver = await testDb.user.findFirstOrThrow({ where: { phone: PHONES.direDriver } });
    await testDb.batch.update({ where: { id: s.batchId }, data: { driverInId: driver.id } });
    const trip = async () => {
      const r = await call(await login(PHONES.direDriver), "GET", "/trips");
      return r.data.trips.find((t: { batchId: string; kind: string }) => t.batchId === s.batchId && t.kind === "IN");
    };
    expect(await trip()).toMatchObject({ boxes: 2, scanned: 0, done: false });
    await mark(s.id, 2);
    expect((await scan(`${s.code}-1`, "AIRPORT_IN", PHONES.direDriver)).status).toBe(200);
    expect(await trip()).toMatchObject({ boxes: 1, scanned: 1, done: true, stops: [{ boxes: 1 }] });
  });
});

describe("2 a lost box comes after the item was sent back", () => {
  it("the other boxes are still here: it goes back with them", async () => {
    const { s, trip } = await goesBackWithoutBox2();
    const r = await scan(`${s.code}-2`);
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect(r.data).toMatchObject({ ready: false, goesBack: trip.code });
    expect((await shipment(s.id)).status).toBe("RETURNED");
    expect((await boxesOf(s.id))[1].branchInAt).toBeTruthy();
    expect((await boxesOf(trip.id)).map((b) => b.lostAt)).toEqual([null, null]);
    expect(await lostReport(s.id)).toMatchObject({ status: "DONE", decision: "NOTHING" });
    // Now the old sticker means the trip back again: both boxes fly home.
    await sendToAirport([trip.id], "Bole", PHONES.direManager);
    expect((await scan(`${s.code}-1`, "BRANCH_IN", PHONES.boleCounter)).data.ready).toBe(false);
    expect((await scan(`${s.code}-2`, "BRANCH_IN", PHONES.boleCounter)).data.ready).toBe(true);
  });

  it("the other boxes left already: it is saved as found, and the message says what to do", async () => {
    const { s, trip } = await goesBackWithoutBox2();
    await sendToAirport([trip.id], "Bole", PHONES.direManager);
    const r = await scan(`${s.code}-2`);
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect(r.data.goesBack).toBeNull();
    expect(r.data.message).toContain("on the way back");
    expect((await lostReport(s.id)).status).toBe("DONE");
    // The trip back does not wait for a box that is not in it.
    expect((await scan(`${s.code}-1`, "BRANCH_IN", PHONES.boleCounter)).data.ready).toBe(true);
  });

  it("another branch can still not scan it", async () => {
    const { s } = await goesBackWithoutBox2();
    expect((await scan(`${s.code}-2`, "BRANCH_IN", PHONES.piassaCounter)).status).toBe(403);
  });
});

describe("3 a box is scanned in and marked as lost at the same moment", () => {
  it("never leaves an open question about a box that is here", async () => {
    for (let i = 0; i < 6; i++) {
      const s = await flying(2);
      const [m, r] = await Promise.all([mark(s.id, 2), scan(`${s.code}-2`)]);
      expect([200, 400, 409]).toContain(m.status);
      expect(r.status).toBe(200);
      expect((await boxesOf(s.id))[1].branchInAt).toBeTruthy();
      expect(await testDb.damageReport.count({ where: { shipmentId: s.id, lost: true, status: "WAITING" } })).toBe(0);
    }
  });
});

describe("4 two managers count the money of the same day", () => {
  type Line = { userId: string; paymentTypeId: string; currency: string; expected: number; counted: number | null };
  const day = "2024-03-05";
  const start = async () => {
    const s = await readyItem();
    const pay = await testDb.payment.findFirstOrThrow({ where: { shipmentId: s.id } });
    const { id: _id, ...copy } = pay;
    const where = { branchId: pay.branchId, dayKey: day };
    await testDb.payment.deleteMany({ where });
    await testDb.moneyCheck.deleteMany({ where });
    const other = await payType("Bank transfer (CBE)");
    await testDb.payment.create({ data: { ...copy, amount: 100, dayKey: day } });
    await testDb.payment.create({ data: { ...copy, amount: 70, dayKey: day, paymentTypeId: other.id } });
    const m = await login(PHONES.boleManager);
    const o = await login(PHONES.owner);
    const read = async (): Promise<Line[]> => (await call(m, "GET", `/money-check?day=${day}`)).data.lines;
    const put = (t: string, lines: object[], note?: string) =>
      call(t, "PUT", "/money-check", { branchId: pay.branchId, day, lines, ...(note === undefined ? {} : { note }) });
    const confirm = (seen: object[]) => call(m, "POST", "/money-check/confirm", { day, seen });
    return { m, o, read, put, confirm, branchId: pay.branchId };
  };

  it("at the same moment: both numbers stay, and a note stays when the other one does not change it", async () => {
    const { m, o, read, put, branchId } = await start();
    const [a, b] = await read();
    for (let i = 1; i <= 5; i++) {
      const rs = await Promise.all([
        put(m, [{ ...a, counted: i }], "note of the manager"),
        put(o, [{ ...b, counted: i * 10 }]),
      ]);
      expect(rs.map((r) => r.status)).toEqual([200, 200]);
      expect((await read()).map((l) => l.counted)).toEqual([i, i * 10]);
    }
    const saved = await testDb.moneyCheck.findFirstOrThrow({ where: { branchId, dayKey: day } });
    expect(saved.note).toBe("note of the manager");
  });

  it("confirm stops when the other manager changed a counted amount", async () => {
    const { m, o, read, put, confirm } = await start();
    await put(
      m,
      (await read()).map((l) => ({ ...l, counted: l.expected })),
    );
    const screen = await read();
    await put(o, [{ ...screen[0], counted: 1 }]);
    const stopped = await confirm(screen);
    expect(stopped.status).toBe(409);
    expect(stopped.data.error).toContain("Someone else changed the counted money");
    const done = await confirm(await read());
    expect(done, JSON.stringify(done.data)).toMatchObject({ status: 200, data: { hasDiff: true } });
    expect((await put(m, [{ ...screen[0], counted: 5 }])).status).toBe(400); // locked now
  });
});

describe("5 small things", () => {
  it("message texts: a page that does not know a new text does not take it away", async () => {
    const o = await login(PHONES.owner);
    const { messageTexts } = (await call(o, "GET", "/settings")).data.settings;
    try {
      await call(o, "PATCH", "/settings", { messageTexts: { ...messageTexts, reminder: "Our own reminder {code}" } });
      const { returned: _r, reminder: _m, ...old } = messageTexts;
      expect((await call(o, "PATCH", "/settings", { messageTexts: old })).status).toBe(200);
      const now = (await call(o, "GET", "/settings")).data.settings.messageTexts;
      expect(now.reminder).toBe("Our own reminder {code}");
    } finally {
      await call(o, "PATCH", "/settings", { messageTexts });
    }
  });

  it('a role can not lose "Sees all branches" while its workers have no branch', async () => {
    const o = await login(PHONES.superAdmin);
    const name = `Office ${Date.now()}`;
    const { role } = (await call(o, "POST", "/roles", { name, permissions: ["shipments.view"], allBranches: true }))
      .data;
    const phone = `+2519${String(Date.now()).slice(-8)}`;
    const made = await call(o, "POST", "/users", {
      name: "No Branch",
      phone,
      password: "sunny-day-7",
      roleId: role.id,
    });
    expect(made.status, JSON.stringify(made.data)).toBe(200);
    const off = () => call(o, "PATCH", `/roles/${role.id}`, { allBranches: false });
    const no = await off();
    expect(no.status).toBe(400);
    expect(no.data.error).toContain("No Branch");
    const worker = await testDb.user.findFirstOrThrow({ where: { phone } });
    await testDb.user.update({ where: { id: worker.id }, data: { branchId: (await branch("Bole")).id } });
    expect((await off()).status).toBe(200);
    // The same name with other big and small letters is the same role for a person.
    expect((await call(o, "POST", "/roles", { name: name.toUpperCase() })).status).toBe(400);
    await testDb.user.update({ where: { id: worker.id }, data: { active: false } });
  });

  it("a report with only a last day shows the 30 days before it", async () => {
    const r = await call(await login(PHONES.owner), "GET", "/reports/money?to=2026-03-31");
    expect(r.data).toMatchObject({ from: "2026-03-02", to: "2026-03-31" });
  });
});
