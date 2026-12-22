// A returned item travels back to the sending branch as its own shipment, with its own code.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { BASE, call, login, PHONES, mustSave, readyItem, sendToAirport, scanIn, shipment, sleep } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
});
afterAll(stopFakeTwilio);

/** The pickup branch asks to send it back, the owner says yes. */
async function sayReturn(id: string, managerPhone = PHONES.direManager) {
  const m = await login(managerPhone);
  const o = await login(PHONES.owner);
  const rq = await call(m, "POST", "/requests", {
    type: "RETURN",
    shipmentId: id,
    reason: "receiver does not want it",
  });
  expect(rq.status).toBe(200);
  const yes = await call(o, "POST", `/requests/${rq.data.request.id}`, { answer: "YES" });
  expect(yes.status, JSON.stringify(yes.data)).toBe(200);
  return rq.data.request.id as string;
}
const tripOf = (id: string) => testDb.shipment.findUnique({ where: { returnOfId: id }, include: { boxes: true } });
const messagesOf = async (id: string) => {
  await sleep(500);
  return testDb.messageLog.findMany({ where: { shipmentId: id } });
};

describe("An item that is READY goes back", () => {
  it("makes a free trip back, from the pickup branch to the sending branch, and the old stickers bring it home", async () => {
    const s = await readyItem({ boxes: 2 });
    const first = await shipment(s.id);
    await sayReturn(s.id);
    expect((await shipment(s.id)).status).toBe("RETURNED");

    const trip = (await tripOf(s.id))!;
    expect(trip).toMatchObject({
      status: "SAVED",
      originBranchId: first.destBranchId,
      destBranchId: first.originBranchId,
      senderId: first.receiverId,
      receiverId: first.senderId,
      paid: true,
      loyaltyUsed: false,
    });
    expect(Number(trip.total)).toBe(0);
    expect(trip.code).toMatch(/^DIR-|^[A-Z]{3}-\d{5,6}$/);
    expect(trip.boxes.map((b) => b.number).sort()).toEqual([1, 2]);

    // One message, only to the person who sent the item.
    const msgs = await messagesOf(trip.id);
    expect(msgs.map((m) => m.kind)).toEqual(["RETURN"]);
    expect(msgs[0].to).toBe(first.sender.phone);
    expect(msgs[0].body).toContain(trip.code);

    // The pickup branch sees it waiting for a flight and puts it in a batch with one click.
    const dm = await login(PHONES.direManager);
    const waiting = await call(dm, "GET", "/batches/waiting");
    expect(waiting.data.waiting.some((w: { toCityId: string }) => w.toCityId === trip.toCityId)).toBe(true);
    await sendToAirport([trip.id], "Bole", PHONES.direManager);

    // At home the OLD sticker (old code) is scanned: it is the trip back.
    const bole = await login(PHONES.boleCounter);
    for (const n of [1, 2]) {
      const r = await call(bole, "POST", "/scan", { text: `${BASE}/t/${s.code}?b=${n}`, step: "BRANCH_IN" });
      expect(r.status, JSON.stringify(r.data)).toBe(200);
      expect(r.data.info.code).toBe(trip.code);
    }
    expect((await shipment(trip.id)).status).toBe("READY");

    // Pick up: the sender may bring the old receipt. No money to pay, and nobody gets "picked up".
    for (const code of [s.code, trip.code]) {
      const found = await call(bole, "GET", `/pickup?q=${code}`);
      expect(found.data.shipments.map((x: { code: string }) => x.code)).toEqual([trip.code]);
      expect(found.data.shipments[0].due).toBe(0);
    }
    const done = await call(bole, "POST", `/shipments/${trip.id}/pickup`, { idChecked: true, who: "receiver" });
    expect(done.status, JSON.stringify(done.data)).toBe(200);
    expect((await messagesOf(trip.id)).map((m) => m.kind).sort()).toEqual(["READY", "RETURN"]);
  });

  it("the tracking page of the old code shows the new code", async () => {
    const s = await readyItem();
    await sayReturn(s.id);
    const trip = (await tripOf(s.id))!;
    const page = await (await fetch(`${BASE}/t/${s.code}`)).text();
    expect(page).toContain(trip.code);
    expect(page).toContain("goes back to");
    expect((await fetch(`${BASE}/t/${trip.code}`)).status).toBe(200);
  });

  it("two people say yes at the same moment: only one trip back", async () => {
    const s = await readyItem();
    const m = await login(PHONES.direManager);
    const o = await login(PHONES.owner);
    const rq = await call(m, "POST", "/requests", { type: "RETURN", shipmentId: s.id, reason: "not wanted" });
    const id = rq.data.request.id;
    const all = await Promise.all([1, 2, 3, 4].map(() => call(o, "POST", `/requests/${id}`, { answer: "YES" })));
    expect(all.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await testDb.shipment.count({ where: { returnOfId: s.id } })).toBe(1);
  });

  it("an unpaid item: the trip back is free, and its note says the first trip was not paid", async () => {
    const s = await readyItem({ payer: "RECEIVER" });
    await sayReturn(s.id);
    const trip = (await tripOf(s.id))!;
    expect(trip.note).toMatch(/was not paid/);
    expect(await testDb.payment.count({ where: { shipmentId: trip.id } })).toBe(0);
  });
});

describe("An item that is still on the way goes back", () => {
  it("it arrives first, then the trip back starts by itself, and the receiver gets no 'ready' message", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { boxes: 2 });
    await sendToAirport([s.id]);
    await sayReturn(s.id, PHONES.boleManager);
    let now = await shipment(s.id);
    expect(now.status).toBe("AT_AIRPORT"); // it is still flying
    expect(now.decision).toBe("RETURN");
    expect(await tripOf(s.id)).toBeNull();

    // Asking again is refused.
    const m = await login(PHONES.direManager);
    const again = await call(m, "POST", "/requests", { type: "RETURN", shipmentId: s.id, reason: "again please" });
    expect(again.status).toBe(400);

    const d = await login(PHONES.direCounter);
    const one = await call(d, "POST", "/scan", { text: `${s.code}-1`, step: "BRANCH_IN" });
    expect(one.data.goesBack).toBeNull();
    const two = await call(d, "POST", "/scan", { text: `${s.code}-2`, step: "BRANCH_IN" });
    expect(two.data.ready).toBe(false);
    expect(two.data.message).toMatch(/must go back/);
    const trip = (await tripOf(s.id))!;
    expect(two.data.goesBack).toBe(trip.code);
    now = await shipment(s.id);
    expect(now.status).toBe("RETURNED");
    expect((await messagesOf(s.id)).some((x) => x.kind === "READY")).toBe(false);
  });

  it("the last box is scanned at the same moment as the yes: never ready AND going back", async () => {
    const c = await login(PHONES.boleCounter);
    const d = await login(PHONES.direCounter);
    const m = await login(PHONES.direManager);
    const o = await login(PHONES.owner);
    for (let i = 0; i < 4; i++) {
      const s = await mustSave(c);
      await sendToAirport([s.id]);
      const rq = await call(m, "POST", "/requests", { type: "RETURN", shipmentId: s.id, reason: "not wanted" });
      const [scan, yes] = await Promise.all([
        call(d, "POST", "/scan", { text: `${s.code}-1`, step: "BRANCH_IN" }),
        call(o, "POST", `/requests/${rq.data.request.id}`, { answer: "YES" }),
      ]);
      expect(scan.status, JSON.stringify(scan.data)).toBe(200);
      expect(yes.status, JSON.stringify(yes.data)).toBe(200);
      expect((await shipment(s.id)).status).toBe("RETURNED");
      expect(await testDb.shipment.count({ where: { returnOfId: s.id } })).toBe(1);
    }
  });
});

describe("What cannot be done with a trip back", () => {
  it("no second return, no cancel, no price change", async () => {
    const s = await readyItem();
    await sayReturn(s.id);
    const trip = (await tripOf(s.id))!;
    const dm = await login(PHONES.direManager);
    const ask = await call(dm, "POST", "/requests", { type: "RETURN", shipmentId: trip.id, reason: "send back again" });
    expect(ask.status).toBe(400);
    expect(ask.data.error).toMatch(/already on its trip back/);
    const cancel = await call(dm, "POST", `/shipments/${trip.id}/cancel`, { reason: "I do not want it" });
    expect(cancel.status).toBe(400);
    const price = await call(dm, "PATCH", `/shipments/${trip.id}`, {
      boxes: [{ id: trip.boxes[0].id, description: "Clothes", declaredValue: 1, weightKg: 9 }],
    });
    expect(price.status).toBe(400);
  });

  it("returned before it left: no trip back, and a scan says give it to the sender", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    await sayReturn(s.id, PHONES.boleManager);
    expect((await shipment(s.id)).status).toBe("RETURNED");
    expect(await tripOf(s.id)).toBeNull();
    const r = await call(c, "POST", "/scan", { text: `${s.code}-1`, step: "AIRPORT_OUT" });
    expect(r.status).toBe(400);
    expect(r.data.error).toMatch(/Give it back to the sender/);
  });

  it("a trip back is not a new item of the sender or of the worker", async () => {
    const s = await readyItem();
    const first = await shipment(s.id);
    await sayReturn(s.id);
    const o = await login(PHONES.owner);
    const cu = await call(o, "GET", `/customers?q=${encodeURIComponent(first.sender.phone)}`);
    expect(JSON.stringify(cu.data)).toContain(first.sender.phone);
    const look = await call(
      await login(PHONES.boleCounter),
      "GET",
      `/customers/lookup?role=sender&phone=${encodeURIComponent(first.receiver.phone)}`,
    );
    expect(look.data.receivers).toEqual([]); // the receiver never sent anything
    void scanIn;
  });
});
