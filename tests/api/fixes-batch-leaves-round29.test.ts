// Bug fixes from round 29 (each role tested from start to end): an item that leaves its flight batch.
// Each test failed BEFORE its fix. The code in each test name (like R29-1) is the bug-hunt round and bug number.
import { describe, it, expect } from "vitest";
import { call, login, PHONES, mustSave, branch, shipment } from "./helpers";

/** A batch at Bole with these items. The counter gives boxes to the airline (the manager may also). */
async function batchWith(n: number) {
  const c = await login(PHONES.boleCounter);
  const m = await login(PHONES.boleManager);
  const items = [];
  for (let i = 0; i < n; i++) items.push(await mustSave(c));
  const dest = await branch("Dire Dawa Center");
  const b = await call(m, "POST", "/batches", {
    toCityId: dest.cityId,
    flightNumber: "ET290",
    shipmentIds: items.map((s) => s.id),
  });
  expect(b.status).toBe(200);
  return { c, m, items, batchId: b.data.batch.id as string };
}
const batchStatus = async (m: string, id: string) => (await call(m, "GET", `/batches/${id}`)).data.batch.status;
const giveToAirline = async (c: string, code: string) =>
  expect((await call(c, "POST", "/scan", { text: `${code}-1`, step: "AIRPORT_OUT" })).status).toBe(200);

describe("R29-1 an item returned to the sender leaves its flight batch", () => {
  it("the returned item is taken out, and the batch goes 'At airport' when the other boxes are given", async () => {
    const { c, m, items, batchId } = await batchWith(2);
    const [back, stays] = items;
    const o = await login(PHONES.owner);
    const rq = await call(m, "POST", "/requests", {
      type: "RETURN",
      shipmentId: back.id,
      reason: "sender wants it back",
    });
    expect(rq.status).toBe(200);
    expect((await call(o, "POST", `/requests/${rq.data.request.id}`, { answer: "YES" })).status).toBe(200);
    const s = await shipment(back.id);
    expect(s.status).toBe("RETURNED");
    // Before the fix it stayed in the batch: its box was "missing" and the batch never went to the airport by itself.
    const missing = await call(m, "GET", `/batches/${batchId}/missing`);
    expect(missing.data.boxes.map((b: { code: string }) => b.code)).toEqual([stays.code]);
    const last = await call(c, "POST", "/scan", { text: `${stays.code}-1`, step: "AIRPORT_OUT" });
    expect(last.data.batchAtAirport).toBe(true);
    expect(await batchStatus(m, batchId)).toBe("AT_AIRPORT");
    expect((await shipment(back.id)).status).toBe("RETURNED"); // it did not fly
  });

  it("all other boxes are already with the airline: the return moves the batch to 'At airport'", async () => {
    const { c, m, items, batchId } = await batchWith(2);
    const [back, gone] = items;
    await giveToAirline(c, gone.code);
    expect(await batchStatus(m, batchId)).toBe("AT_BRANCH");
    const o = await login(PHONES.owner);
    const rq = await call(m, "POST", "/requests", {
      type: "RETURN",
      shipmentId: back.id,
      reason: "sender wants it back",
    });
    expect((await call(o, "POST", `/requests/${rq.data.request.id}`, { answer: "YES" })).status).toBe(200);
    expect(await batchStatus(m, batchId)).toBe("AT_AIRPORT");
  });

  it("a box is already with the airline: the return is refused (the item flies), and the question stays open", async () => {
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const s = await mustSave(c, { boxes: 2 });
    const dest = await branch("Dire Dawa Center");
    const b = await call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET291", shipmentIds: [s.id] });
    await giveToAirline(c, s.code);
    const o = await login(PHONES.owner);
    const rq = await call(m, "POST", "/requests", { type: "RETURN", shipmentId: s.id, reason: "sender wants it back" });
    const yes = await call(o, "POST", `/requests/${rq.data.request.id}`, { answer: "YES" });
    expect(yes.status).toBe(400);
    expect(yes.data.error).toMatch(/already with the airline/);
    expect((await shipment(s.id)).status).toBe("IN_BATCH");
    const list = await call(o, "GET", "/requests?status=WAITING");
    expect(JSON.stringify(list.data)).toContain(rq.data.request.id);
    expect(b.status).toBe(200);
  });
});

describe("R29-2 the batch goes 'At airport' by itself when the last box left is already with the airline", () => {
  it("after a cancel", async () => {
    const { c, m, items, batchId } = await batchWith(2);
    const [cancel, gone] = items;
    await giveToAirline(c, gone.code);
    expect((await call(m, "POST", `/shipments/${cancel.id}/cancel`, { reason: "customer changed mind" })).status).toBe(
      200,
    );
    expect(await batchStatus(m, batchId)).toBe("AT_AIRPORT");
  });

  it("after the manager takes an item out of the batch", async () => {
    const { c, m, items, batchId } = await batchWith(2);
    const [out, gone] = items;
    await giveToAirline(c, gone.code);
    const r = await call(m, "POST", `/batches/${batchId}/items`, { remove: [out.id] });
    expect(r.data.removed).toBe(1);
    expect(await batchStatus(m, batchId)).toBe("AT_AIRPORT");
    expect((await shipment(out.id)).status).toBe("SAVED");
  });
});

describe("R29-3 form errors are in easy English (not the words of the checking library)", () => {
  it("Settings > Rules: an empty or wrong number says which box and what to type", async () => {
    const o = await login(PHONES.owner);
    const cases: [Record<string, unknown>, RegExp][] = [
      [{ maxWeightKg: 0 }, /Max weight must be more than 0 kg/],
      [{ maxWeightKg: null }, /Max weight: please type a number/],
      [{ notPickedUpDays: 2.5 }, /whole number/],
      [{ lateFactor: 0.5 }, /Late item alert: 1 or more/],
      [{ messageCost: { SMS: -1 } }, /Message price: 0 or more/],
    ];
    for (const [b, text] of cases) {
      const r = await call(o, "PATCH", "/settings", b);
      expect(r.status).toBe(400);
      expect(r.data.error).toMatch(text);
      expect(r.data.error).not.toMatch(/Too small|Too big|expected|notPickedUpDays|maxWeightKg/);
    }
  });

  it("Settings > Rules: an empty 'Auto logout' box gets an easy message and nothing changes", async () => {
    const o = await login(PHONES.owner);
    const before = (await call(o, "GET", "/settings")).data.settings.idleLogoutMinutes;
    const r = await call(o, "PATCH", "/settings", { idleLogoutMinutes: null });
    expect(r.status).toBe(400);
    expect(r.data.error).toMatch(/Auto logout: please type a number of minutes/);
    expect((await call(o, "GET", "/settings")).data.settings.idleLogoutMinutes).toBe(before);
  });

  it("counter changes a box: a 1-letter text says 'too short', not 'expected string to have >=2 characters'", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const box = (await shipment(s.id)).boxes[0];
    const r = await call(c, "PATCH", `/shipments/${s.id}`, {
      boxes: [{ id: box.id, description: "x", declaredValue: 100 }],
    });
    expect(r.status).toBe(400);
    expect(r.data.error).toBe("More details: please type at least 2 letters, or leave it empty.");
  });

  it("super admin adds a country with a wrong phone length: easy words", async () => {
    const sa = await login(PHONES.superAdmin);
    const r = await call(sa, "POST", "/countries", {
      code: "ZZ",
      name: "Test land",
      phoneCode: "+999",
      phoneLength: 2,
      currencies: ["ZZZ"],
      timeZone: "Africa/Addis_Ababa",
    });
    expect(r.status).toBe(400);
    expect(r.data.error).toBe("Numbers after the phone code: from 4 to 13.");
  });
});
