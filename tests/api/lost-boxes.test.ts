// Lost boxes, the alert for money that nobody confirmed, and the 2 new WhatsApp templates
// (26 Dec 2026, see docs/DECISIONS.md).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PHONES, branch, call, login, mustSave, payType, readyItem, scanIn, sendToAirport, shipment } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
});
afterAll(stopFakeTwilio);

const mark = async (id: string, box: number, lost = true, phone = PHONES.direManager) =>
  call(await login(phone), "POST", `/shipments/${id}/lost`, { box, lost, note: lost ? "the airline lost it" : "" });
const scan = async (text: string, step = "BRANCH_IN", phone = PHONES.direCounter) =>
  call(await login(phone), "POST", "/scan", { text, step });
const pickup = async (id: string, extra = {}) =>
  call(await login(PHONES.direCounter), "POST", `/shipments/${id}/pickup`, {
    idChecked: true,
    who: "receiver",
    ...extra,
  });
const reports = (id: string) => testDb.damageReport.findMany({ where: { shipmentId: id, lost: true } });

/** Saved at Bole with some boxes and given to the airline. */
async function flying(boxes: number, opts: Parameters<typeof mustSave>[1] = {}) {
  const s = await mustSave(await login(PHONES.boleCounter), { boxes, ...opts });
  const batch = await sendToAirport([s.id]);
  return { ...s, batchId: batch.id };
}

describe("a lost box", () => {
  it("the other box is ready and can be picked up; the owner decides the money", async () => {
    const s = await flying(2);
    await scanIn(s.code, 1);
    expect((await pickup(s.id)).status).toBe(400);
    const r = await mark(s.id, 2);
    expect(r.data).toMatchObject({ ready: true, allLost: false });
    expect((await shipment(s.id)).status).toBe("READY");
    // The batch is finished too, and nobody looks for the lost box any more.
    expect((await testDb.batch.findUniqueOrThrow({ where: { id: s.batchId } })).status).toBe("DONE");
    const finish = await call(await login(PHONES.direCounter), "PUT", "/scan", { batchId: s.batchId });
    expect(finish.data.missing).toEqual([]);
    expect((await pickup(s.id)).status).toBe(200);
    const [q] = await reports(s.id);
    expect(q).toMatchObject({ status: "WAITING", boxNumbers: [2], photos: [] });
    const o = await login(PHONES.owner);
    expect((await call(o, "POST", `/damage/${q.id}`, { decision: "FIX" })).status).toBe(400);
    expect((await call(o, "POST", `/damage/${q.id}`, { decision: "PAY", amount: 150 })).status).toBe(200);
    // The item stays paid: the lost box does not make it "not paid".
    expect((await shipment(s.id)).paid).toBe(true);
  });

  it("marked first: the item gets ready when the last other box is scanned", async () => {
    const s = await flying(3);
    expect((await mark(s.id, 1)).data.ready).toBe(false);
    expect((await scan(`${s.code}-2`)).data.ready).toBe(false);
    const last = await scan(`${s.code}-3`);
    expect(last.data.ready).toBe(true);
    expect(last.data.message).toContain("here or lost");
  });

  it("two managers mark the last two boxes at the same moment: the item is closed once, with one refund question", async () => {
    const s = await flying(2);
    const both = await Promise.all([mark(s.id, 1), mark(s.id, 2)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(both.filter((r) => r.data.allLost)).toHaveLength(1);
    const now = await shipment(s.id);
    expect(now).toMatchObject({ status: "CANCELLED", cancelReason: "All boxes are lost." });
    const asks = await testDb.ownerRequest.findMany({ where: { shipmentId: s.id } });
    expect(asks).toHaveLength(1);
    expect(asks[0]).toMatchObject({ type: "REFUND", status: "WAITING" });
    expect(Number(asks[0].amount)).toBe(now.paidAmount);
    expect((await testDb.batch.findUniqueOrThrow({ where: { id: s.batchId } })).status).toBe("DONE");
  });

  it("a return that waited for the lost box starts now, without that box", async () => {
    const s = await flying(2);
    await scanIn(s.code, 1);
    const ask = await call(await login(PHONES.direManager), "POST", "/requests", {
      type: "RETURN",
      shipmentId: s.id,
      reason: "the receiver does not want it",
    });
    const yes = await call(await login(PHONES.owner), "POST", `/requests/${ask.data.request.id}`, { answer: "YES" });
    expect(yes.status).toBe(200);
    const r = await mark(s.id, 2);
    expect(r.data.goesBack).toBeTruthy();
    const trip = await testDb.shipment.findUniqueOrThrow({ where: { returnOfId: s.id } });
    // At home, the one box that came back is enough.
    const batch = await sendToAirport([trip.id], "Bole", PHONES.direManager);
    expect((await testDb.batch.findUniqueOrThrow({ where: { id: batch.id } })).status).toBe("AT_AIRPORT");
    const home = await scan(`${s.code}-1`, "BRANCH_IN", PHONES.boleCounter);
    expect(home.data.ready, JSON.stringify(home.data)).toBe(true);
  });

  it("a lost box that comes later is scanned in, also after pick up, and the question closes", async () => {
    const s = await flying(2);
    await mark(s.id, 2);
    await scanIn(s.code, 1);
    expect((await pickup(s.id)).status).toBe(200);
    expect((await scan(`${s.code}-1`)).status).toBe(400); // this one was picked up
    const r = await scan(`${s.code}-2`);
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect(r.data.message).toContain("marked as lost");
    expect((await shipment(s.id)).status).toBe("PICKED_UP");
    expect((await reports(s.id))[0]).toMatchObject({ status: "DONE", decision: "NOTHING" });
    expect((await scan(`${s.code}-2`)).status).toBe(400); // not lost any more
  });

  it("marked by mistake: the item waits for the box again", async () => {
    const s = await flying(2);
    await mark(s.id, 2);
    expect((await mark(s.id, 2, false)).status).toBe(200);
    expect((await scan(`${s.code}-1`)).data.ready).toBe(false);
    expect((await scan(`${s.code}-2`)).data.ready).toBe(true);
    expect((await reports(s.id))[0].status).toBe("DONE");
  });

  it("only a manager of the pickup branch, only on the way, and not a box that is here", async () => {
    const saved = await mustSave(await login(PHONES.boleCounter), { boxes: 2 });
    expect((await mark(saved.id, 1)).status).toBe(400);
    const s = await flying(2);
    expect((await mark(s.id, 2, true, PHONES.direCounter)).status).toBe(403);
    expect((await mark(s.id, 2, true, PHONES.boleManager)).status).toBe(403);
    await scanIn(s.code, 1);
    expect((await mark(s.id, 1)).status).toBe(400);
    expect((await mark(s.id, 9)).status).toBe(400);
  });

  it("receiver pays: the full price is taken for the boxes that came", async () => {
    const s = await flying(2, { payer: "RECEIVER" });
    await mark(s.id, 2);
    await scanIn(s.code, 1);
    const cash = await payType("Cash");
    const r = await pickup(s.id, { payment: { paymentTypeId: cash.id } });
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect((await shipment(s.id)).paid).toBe(true);
  });
});

describe("money that nobody confirmed", () => {
  it("the branch and the office get one alert, after 10:00 and only once a day", async () => {
    // This part runs the job here, not in the test app, so it needs the address of the test database.
    process.env.DATABASE_URL ??=
      process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/cargoms_test";
    const { moneyCheckAlerts } = await import("@/modules/money-check/open-days");
    const b = await branch("Bole");
    const today = new Date().toISOString().slice(0, 10);
    const day = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
    const pay = await testDb.payment.findFirstOrThrow({ where: { branchId: b.id, amount: { gt: 0 } } });
    const { id: _id, at: _at, ...copy } = pay;
    const extra = await testDb.payment.create({ data: { ...copy, amount: 100, dayKey: day } });
    const where = { branchId_dayKey: { branchId: b.id, dayKey: day } };
    const old = await testDb.moneyCheck.findUnique({ where });
    if (old) await testDb.moneyCheck.update({ where, data: { status: "OPEN" } });
    const alerts = () => testDb.alert.findMany({ where: { type: "money_open" } });
    try {
      await testDb.alert.deleteMany({ where: { type: "money_open" } });
      await moneyCheckAlerts(new Date(`${today}T05:00:00Z`)); // 8:00 in Addis Ababa
      expect(await alerts()).toHaveLength(0);
      await moneyCheckAlerts(new Date(`${today}T09:00:00Z`));
      await moneyCheckAlerts(new Date(`${today}T09:30:00Z`));
      const made = await alerts();
      expect(made.filter((a) => a.branchId === b.id)).toHaveLength(1);
      expect(made.filter((a) => !a.branchId)).toHaveLength(1);
      expect(made.find((a) => !a.branchId)!.title + made.find((a) => !a.branchId)!.body).toContain("Bole");
      // "Past checks" has the day too, for the office and for the branch.
      for (const who of [PHONES.owner, PHONES.boleManager]) {
        const h = await call(await login(who), "GET", "/money-check/history");
        expect(h.data.open).toContainEqual(expect.objectContaining({ branchId: b.id, day, branchName: "Bole" }));
      }
      type Alert = { type: string; branchId: string | null };
      const sees = async (phone: string) =>
        ((await call(await login(phone), "GET", "/alerts")).data.alerts as Alert[]).filter(
          (a) => a.type === "money_open",
        );
      expect((await sees(PHONES.boleManager)).map((a) => a.branchId)).toEqual([b.id]);
      expect((await sees(PHONES.owner)).map((a) => a.branchId)).toEqual([null]);
      expect(await sees(PHONES.boleCounter)).toEqual([]);
    } finally {
      await testDb.payment.delete({ where: { id: extra.id } });
      if (old) await testDb.moneyCheck.update({ where, data: { status: old.status } });
    }
  });
});

describe("WhatsApp templates", () => {
  it("the goes back and the reminder messages use their own template", async () => {
    const sa = await login(PHONES.superAdmin);
    const none = { SAVED_SENDER: "", SAVED_RECEIVER: "", READY: "", PICKED_UP: "" };
    const templates = { ...none, RETURN: "HX" + "a".repeat(32), REMINDER: "HX" + "b".repeat(32) };
    const off = { on: true, accountSid: "", authToken: "", smsFrom: "", whatsappFrom: "", templates: none };
    const keys = { ...off, accountSid: "AC" + "1".repeat(32), authToken: "token-12345678", templates };
    // An old settings page does not send the two new ones: that still works.
    expect((await call(sa, "PUT", "/settings/twilio", off)).status).toBe(200);
    expect((await call(sa, "PUT", "/settings/twilio", { ...keys, whatsappFrom: "+14155238886" })).status).toBe(200);
    try {
      const s = await readyItem();
      const ask = await call(await login(PHONES.direManager), "POST", "/requests", {
        type: "RETURN",
        shipmentId: s.id,
        reason: "the receiver does not want it",
      });
      fake.calls.length = 0;
      await call(await login(PHONES.owner), "POST", `/requests/${ask.data.request.id}`, { answer: "YES" });
      const trip = await testDb.shipment.findUniqueOrThrow({ where: { returnOfId: s.id } });
      await expect.poll(() => fake.calls.find((c) => c.template === templates.RETURN)?.vars).toContain(trip.code);
      const other = await readyItem();
      const row = await testDb.messageLog.create({
        data: { shipmentId: other.id, kind: "REMINDER", to: "+251911223344", body: "x", status: "FAILED" },
      });
      await call(sa, "POST", `/messages/${row.id}/resend`);
      await expect.poll(() => fake.calls.find((c) => c.template === templates.REMINDER)?.vars).toContain(other.code);
    } finally {
      await call(sa, "PUT", "/settings/twilio", off);
    }
  });
});
