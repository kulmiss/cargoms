// Bugs found in the deep bug hunt of 23 Dec 2026 (see docs/DECISIONS.md).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  BASE,
  call,
  login,
  PHONES,
  mustSave,
  saveItem,
  payType,
  readyItem,
  sendToAirport,
  scanIn,
  shipment,
  PASSWORD,
  branch,
} from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
});
afterAll(stopFakeTwilio);

const KM4_MANAGER = "+252610000010";
const cron = () => fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
const page = async (path: string, token?: string) =>
  (await (await fetch(BASE + path, { headers: token ? { cookie: `cms_session=${token}` } : {} })).text())
    // The page puts small marks between two texts. Take them out, so the test reads plain text.
    .replace(/<!-- -->/g, "");
const askAndYes = async (asker: string, type: "REFUND" | "RETURN", shipmentId: string) => {
  const ask = await call(asker, "POST", "/requests", { type, shipmentId, reason: "Customer asked" });
  expect(ask.status).toBe(200);
  const yes = await call(await login(PHONES.owner), "POST", `/requests/${ask.data.request.id}`, { answer: "YES" });
  expect(yes.status).toBe(200);
};

describe("F1 pickup in another country after the money was given back", () => {
  it("Mogadishu cannot take birr; Bole takes it, then the pickup works", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { to: "Mogadishu KM4" }); // sender pays in ETB at Bole
    await sendToAirport([s.id], "Mogadishu KM4");
    await scanIn(s.code, 1, PHONES.mogadishuCounter);
    await askAndYes(await login(KM4_MANAGER), "REFUND", s.id); // all the money goes back
    expect((await shipment(s.id)).paid).toBe(false);

    const mq = await login(PHONES.mogadishuCounter);
    const cash = await payType("Cash");
    const pickup = { idChecked: true, who: "receiver", payment: { paymentTypeId: cash.id } };
    const no = await call(mq, "POST", `/shipments/${s.id}/pickup`, pickup);
    expect(no.status).toBe(400);
    expect(no.data.error).toMatch(/Mogadishu KM4 cannot take ETB\. Ask Bole to take the payment first\./);
    const after = await shipment(s.id);
    expect(after.status).toBe("READY");
    expect(after.payments.filter((p) => p.branchId === after.destBranchId)).toHaveLength(0);

    // The right way: the sending branch takes the birr. Then Mogadishu gives the item.
    expect((await call(c, "POST", `/shipments/${s.id}/pay`, { paymentTypeId: cash.id })).status).toBe(200);
    const yes = await call(mq, "POST", `/shipments/${s.id}/pickup`, { idChecked: true, who: "receiver" });
    expect(yes.status).toBe(200);
    expect((await shipment(s.id)).status).toBe("PICKED_UP");
  });
});

describe("F2 money check: money given back is a minus number", () => {
  it("the manager can type the minus number, and then the line is OK", async () => {
    // A NEW manager, only for this test. With the demo manager the test failed sometimes on GitHub: other test
    // files run at the same time and take money under his name, so his line was not a minus any more.
    const o = await login(PHONES.owner);
    const roles = (await call(o, "GET", "/roles")).data.roles as { id: string; key: string }[];
    const phone = "+2519" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const made = await call(o, "POST", "/users", {
      name: "Minus Line Manager",
      phone,
      password: PASSWORD,
      roleId: roles.find((r) => r.key === "branch_manager")!.id,
      branchId: (await branch("Dire Dawa Center")).id,
    });
    expect(made.status).toBe(200);
    const m = await login(phone);
    const s = await mustSave(await login(PHONES.direCounter), { to: "Bole" });
    // The payment was on an old day. Today only the refund is left: a minus line under the manager's name.
    await testDb.payment.updateMany({ where: { shipmentId: s.id }, data: { dayKey: "2026-12-01" } });
    await askAndYes(m, "REFUND", s.id);
    const me = (await call(m, "GET", "/auth/me")).data.user.id as string;
    const day = await call(m, "GET", "/money-check");
    const line = day.data.lines.find((l: { userId: string; expected: number }) => l.userId === me && l.expected < 0);
    expect(line).toBeTruthy();
    const put = await call(m, "PUT", "/money-check", {
      day: day.data.day,
      lines: [
        { userId: line.userId, paymentTypeId: line.paymentTypeId, currency: line.currency, counted: line.expected },
      ],
    });
    expect(put.status).toBe(200);
    const again = (await call(m, "GET", "/money-check")).data.lines.find(
      (l: { userId: string; paymentTypeId: string; currency: string }) =>
        l.userId === line.userId && l.paymentTypeId === line.paymentTypeId && l.currency === line.currency,
    );
    expect(again.counted).toBe(again.expected);
  });
});

describe("F3 the price changed while the new item form was open", () => {
  it("the item is not saved with a price the worker did not see", async () => {
    const c = await login(PHONES.boleCounter);
    const first = await mustSave(c);
    const total = (await shipment(first.id)).total;
    const sender = { phone: "0911777001", name: "Old Price Sender" };
    const before = await testDb.shipment.count({ where: { senderName: sender.name } });
    const paidBefore = await testDb.payment.count({ where: { shipment: { senderName: sender.name } } });

    const no = await saveItem(c, { extra: { sender, expectTotal: total + 5 } });
    expect(no.status).toBe(409);
    expect(no.data.error).toBe(`The price is now ${total} ETB. Please check the new price and save again.`);
    expect(await testDb.shipment.count({ where: { senderName: sender.name } })).toBe(before);
    // No money was taken for the item that was not saved.
    expect(await testDb.payment.count({ where: { shipment: { senderName: sender.name } } })).toBe(paidBefore);

    const yes = await saveItem(c, { extra: { sender, expectTotal: total } });
    expect(yes.status).toBe(200);
  });
});

describe("F4 a trip back that the sender does not pick up", () => {
  it("the owner's question says it is a trip back, and 'Keep it' closes the question", async () => {
    const o = await login(PHONES.owner);
    const s = await readyItem();
    await askAndYes(await login(PHONES.direManager), "RETURN", s.id);
    const trip = (await testDb.shipment.findUnique({ where: { returnOfId: s.id } }))!;
    await sendToAirport([trip.id], "Bole", PHONES.direManager);
    await scanIn(trip.code, 1, PHONES.boleCounter);
    await testDb.shipment.update({ where: { id: trip.id }, data: { readyAt: new Date(Date.now() - 40 * 864e5) } });
    expect((await cron()).status).toBe(200);

    const list = await call(o, "GET", "/requests?status=WAITING");
    const q = list.data.requests.find(
      (r: { type: string; shipment: { id: string } }) => r.type === "NOT_PICKED_UP" && r.shipment.id === trip.id,
    );
    expect(q).toBeTruthy();
    expect(q.shipment.returnOfId).toBe(s.id); // the screen hides "Return it" with this
    expect(q.reason).toMatch(/It came back to the sender, and the sender did not take it\./);

    // "Return it" can never work for a trip back. The question must not get lost because of it.
    const ret = await call(o, "POST", `/requests/${q.id}`, { answer: "YES", decision: "RETURN" });
    expect(ret.status).toBe(400);
    const keep = await call(o, "POST", `/requests/${q.id}`, { answer: "YES", decision: "KEEP" });
    expect(keep.status).toBe(200);
    expect((await testDb.ownerRequest.findUnique({ where: { id: q.id } }))?.status).toBe("YES");
  });
});

describe("F5 F6 the receipt and the sticker", () => {
  it("a trip back (nothing to pay) does not say NOT PAID", async () => {
    const s = await readyItem();
    await askAndYes(await login(PHONES.direManager), "RETURN", s.id);
    const trip = (await testDb.shipment.findUnique({ where: { returnOfId: s.id } }))!;
    const html = await page(`/print/${trip.id}?doc=all&size=a4`, await login(PHONES.direManager));
    expect(html).toContain("Nothing to pay");
    expect(html).toContain("Trip back to the sender");
    expect(html).not.toContain("NOT PAID");
  });

  it("an item that is not paid still says NOT PAID", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { payer: "RECEIVER" });
    const html = await page(`/print/${s.id}`, c);
    expect(html).toContain("NOT PAID");
    expect(html).not.toContain("Nothing to pay");
  });

  it("the sticker shows the date in the Ethiopian calendar when the company uses it", async () => {
    const sa = await login(PHONES.superAdmin);
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const old = (await call(sa, "GET", "/settings")).data.settings.calendar;
    expect((await call(sa, "PATCH", "/settings", { calendar: "ethiopian" })).status).toBe(200);
    try {
      const html = await page(`/print/${s.id}?doc=stickers`, c);
      // The other calendar is 7 or 8 years behind. The sticker must not show this year.
      expect(html).not.toContain(String(new Date().getUTCFullYear()));
    } finally {
      expect((await call(sa, "PATCH", "/settings", { calendar: old })).status).toBe(200);
    }
  });
});

describe("F7 the public tracking page of an item that never left", () => {
  it("a cancelled item shows the sender's branch, not the pickup branch", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    const r = await call(await login(PHONES.boleManager), "POST", `/shipments/${s.id}/cancel`, { reason: "test" });
    expect(r.status).toBe(200);
    const html = await page(`/t/${s.code}`);
    expect(html).toContain("Cancelled");
    expect(html).toContain("This item was cancelled. Please call Bole.");
    expect(html).toContain("The item is at this branch");
    expect(html).toContain("Bole road, near Edna Mall");
    expect(html).not.toContain("Kezira, main street"); // the Dire Dawa address
  });

  it("an item on the way still shows the pickup branch", async () => {
    const s = await readyItem();
    const html = await page(`/t/${s.code}`);
    expect(html).toContain("Pickup branch");
    expect(html).toContain("Kezira, main street");
    expect(html).not.toContain("The item is at this branch");
  });
});

describe("F9 a box is scanned out at the same moment the item is cancelled", () => {
  it("never: a cancelled item with a box at the airline", async () => {
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const dest = (await shipment((await mustSave(c)).id)).destBranch;
    for (let i = 0; i < 12; i++) {
      const s = await mustSave(c);
      const b = await call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET9", shipmentIds: [s.id] });
      expect(b.status).toBe(200);
      const [scan, cancel] = await Promise.all([
        call(c, "POST", "/scan", { text: `${s.code}-1`, step: "AIRPORT_OUT" }),
        call(m, "POST", `/shipments/${s.id}/cancel`, { reason: "same moment" }),
      ]);
      const now = await testDb.shipment.findUnique({ where: { id: s.id }, include: { boxes: true } });
      const out = now!.boxes.some((x) => x.airportOutAt);
      // Only one of the two can win.
      expect(now!.status === "CANCELLED" && out, `scan ${scan.status}, cancel ${cancel.status}`).toBe(false);
      expect(scan.status === 200 && cancel.status === 200).toBe(false);
      expect([200, 400, 409]).toContain(scan.status);
    }
  });

  it("never: an item taken out of its batch with a box at the airline", async () => {
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const dest = (await shipment((await mustSave(c)).id)).destBranch;
    for (let i = 0; i < 12; i++) {
      const s = await mustSave(c);
      const b = await call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET9", shipmentIds: [s.id] });
      expect(b.status).toBe(200);
      const [scan, out] = await Promise.all([
        call(c, "POST", "/scan", { text: `${s.code}-1`, step: "AIRPORT_OUT" }),
        call(m, "POST", `/batches/${b.data.batch.id}/items`, { add: [], remove: [s.id] }),
      ]);
      const now = await testDb.shipment.findUnique({ where: { id: s.id }, include: { boxes: true } });
      const atAirline = now!.boxes.some((x) => x.airportOutAt);
      expect(now!.batchId === null && atAirline, `scan ${scan.status}, take out ${out.status}`).toBe(false);
      // The item is in one clear state: still at the branch, or with the airline in its batch.
      expect(now!.status).toBe(atAirline ? "AT_AIRPORT" : now!.batchId ? "IN_BATCH" : "SAVED");
    }
  });
});

describe("F10 a 'Return it?' question that waits when the item is picked up or cancelled", () => {
  it("picked up: the question is closed by the system", async () => {
    const s = await readyItem();
    const ask = await call(await login(PHONES.direManager), "POST", "/requests", {
      type: "RETURN",
      shipmentId: s.id,
      reason: "Receiver does not answer",
    });
    expect(ask.status).toBe(200);
    const w = await login(PHONES.direCounter);
    expect((await call(w, "POST", `/shipments/${s.id}/pickup`, { idChecked: true, who: "receiver" })).status).toBe(200);
    const q = await testDb.ownerRequest.findUnique({ where: { id: ask.data.request.id } });
    expect(q).toMatchObject({ status: "NO", answeredBy: "System" });
    expect(q?.answerNote).toMatch(/picked up/);
  });

  it("cancelled: the question is closed by the system", async () => {
    const m = await login(PHONES.boleManager);
    const s = await mustSave(await login(PHONES.boleCounter), { payer: "RECEIVER" });
    const ask = await call(m, "POST", "/requests", { type: "RETURN", shipmentId: s.id, reason: "Sender wants it" });
    expect(ask.status).toBe(200);
    expect((await call(m, "POST", `/shipments/${s.id}/cancel`, { reason: "sender took it" })).status).toBe(200);
    const q = await testDb.ownerRequest.findUnique({ where: { id: ask.data.request.id } });
    expect(q).toMatchObject({ status: "NO", answeredBy: "System" });
  });
});

describe("F11 a zero byte in a text box", () => {
  it("is taken out; the form is saved (before: 'Something went wrong')", async () => {
    const s = await mustSave(await login(PHONES.boleCounter), { payer: "RECEIVER" });
    const r = await call(await login(PHONES.boleManager), "POST", `/shipments/${s.id}/cancel`, {
      reason: "wrong\u0000 item",
    });
    expect(r.status).toBe(200);
    expect((await testDb.shipment.findUnique({ where: { id: s.id } }))?.cancelReason).toBe("wrong item");
  });
});

describe("Home page: 'saved by me today'", () => {
  it("does not count an item that was cancelled", async () => {
    const c = await login(PHONES.piassaCounter);
    const mine = async () => (await call(c, "GET", "/dashboard")).data.cards.mine as number;
    const s = await mustSave(c, { payer: "RECEIVER" });
    const before = await mine();
    const r = await call(await login(PHONES.piassaManager), "POST", `/shipments/${s.id}/cancel`, { reason: "test" });
    expect(r.status).toBe(200);
    expect(await mine()).toBe(before - 1);
  });
});
