// UI and UX fixes, sixth round (25 Dec 2026): saving two times, two people on one shipment, new company, tracking off.
import { describe, it, expect, afterAll, beforeAll } from "vitest";
import { call, login, PHONES, branch, category, tag, payType, mustSave, randomPhone } from "./helpers";
import { testDb } from "./db";

const key = () => `test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
let counter: string, manager: string, owner: string, sa: string;
beforeAll(async () => {
  counter = await login(PHONES.boleCounter);
  manager = await login(PHONES.boleManager);
  owner = await login(PHONES.owner);
  sa = await login(PHONES.superAdmin);
});

async function form(name: string) {
  return {
    destBranchId: (await branch("Dire Dawa Center")).id,
    sender: { phone: randomPhone(), name },
    receiver: { phone: randomPhone(), name: "Receiver Six" },
    boxes: [{ categoryId: (await category("Small box")).id, tagIds: [(await tag("Clothes")).id], declaredValue: 100 }],
    payer: "SENDER",
    currency: "ETB",
    payment: { paymentTypeId: (await payType("Cash")).id },
  };
}
const save = (body: unknown, k: string) => call(counter, "POST", "/shipments", body, { "x-form-key": k });
const saved = (name: string) => testDb.shipment.count({ where: { senderName: name } });

describe("the same form is saved only once", () => {
  it("Save pressed again gives the same shipment", async () => {
    const body = await form(`Once ${key()}`);
    const k = key();
    const a = await save(body, k);
    const b = await save(body, k);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(b.data.shipment.code).toBe(a.data.shipment.code);
    expect(await saved(body.sender.name)).toBe(1);
  });
  it("two presses at the same moment", async () => {
    const body = await form(`Twice ${key()}`);
    const k = key();
    const all = await Promise.all([save(body, k), save(body, k), save(body, k)]);
    expect(new Set(all.map((r) => r.data.shipment?.code)).size).toBe(1);
    expect(await saved(body.sender.name)).toBe(1);
  });
  it("changed after the first save: it says so, and saves nothing", async () => {
    const body = await form(`Changed ${key()}`);
    const k = key();
    await save(body, k);
    const r = await save({ ...body, note: "new" }, k);
    expect(r.status).toBe(409);
    expect(r.data.error).toContain("already saved");
    expect(await saved(body.sender.name)).toBe(1);
  });
  it("a save that did not work can be fixed and saved with the same key", async () => {
    const body = await form(`Fixed ${key()}`);
    const k = key();
    expect((await save({ ...body, sender: { ...body.sender, phone: "12345" } }, k)).status).toBe(400);
    expect((await save(body, k)).status).toBe(200);
  });
  it("the key of one worker does nothing for another worker", async () => {
    const body = await form(`Other ${key()}`);
    const k = key();
    await save(body, k);
    const r = await call(manager, "POST", "/shipments", body, { "x-form-key": k });
    expect(r.status).toBe(200);
    expect(await saved(body.sender.name)).toBe(2);
  });
  it("flight batches and supplies too", async () => {
    const toCityId = (await branch("Dire Dawa Center")).cityId;
    const k = key();
    const batch = () => call(manager, "POST", "/batches", { toCityId }, { "x-form-key": k });
    const [a, b] = [await batch(), await batch()];
    expect(a.status).toBe(200);
    expect(b.data.batch.id).toBe(a.data.batch.id);

    const item = await testDb.supplyItem.findFirstOrThrow({ where: { active: true } });
    const branchId = (await branch("Bole")).id;
    const count = async () =>
      (await testDb.supplyStock.findFirst({ where: { branchId, itemId: item.id } }))?.count ?? 0;
    const before = await count();
    const k2 = key();
    const send = () =>
      call(owner, "POST", "/supplies/sends", { branchId, lines: [{ itemId: item.id, qty: 3 }] }, { "x-form-key": k2 });
    expect([(await send()).status, (await send()).status]).toEqual([200, 200]);
    expect(await count()).toBe(before + 3);
  });
});

describe("two people change the same shipment", () => {
  it("the second save does not wipe the note of the first one", async () => {
    const s = await mustSave(counter);
    const change = (t: string, note: string, seen: string) =>
      call(t, "PATCH", `/shipments/${s.id}`, { note, seen: { note: seen } });
    expect((await change(manager, "Call first", "")).status).toBe(200);
    const r = await change(counter, "Glass", "");
    expect(r.status).toBe(409);
    expect(r.data.error).toContain("the note");
    expect((await testDb.shipment.findUniqueOrThrow({ where: { id: s.id } })).note).toBe("Call first");
    // Now the worker saw the new note, and saves on purpose.
    expect((await change(counter, "Call first. Glass", "Call first")).status).toBe(200);
  });
  it("different things can be changed at the same time", async () => {
    const s = await mustSave(counter);
    const box = await testDb.box.findFirstOrThrow({ where: { shipmentId: s.id } });
    await call(manager, "PATCH", `/shipments/${s.id}`, { note: "Call first", seen: { note: "" } });
    const r = await call(counter, "PATCH", `/shipments/${s.id}`, {
      boxes: [{ id: box.id, description: "Shoes", declaredValue: 5 }],
      seen: {
        boxes: [
          {
            id: box.id,
            description: box.description,
            declaredValue: Number(box.declaredValue),
            photoUrl: box.photoUrl,
            categoryId: box.categoryId,
            weightKg: box.weightKg == null ? null : Number(box.weightKg),
          },
        ],
      },
    });
    expect(r.status).toBe(200);
    expect(r.data.shipment).toMatchObject({ note: "Call first" });
  });
  it("a cancelled shipment is called cancelled, not gone", async () => {
    const s = await mustSave(counter);
    await call(manager, "POST", `/shipments/${s.id}/cancel`, { reason: "Test cancel" });
    const r = await call(counter, "PATCH", `/shipments/${s.id}`, { note: "x" });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain("was cancelled");
    expect((await call(manager, "POST", `/shipments/${s.id}/cancel`, { reason: "Again" })).data.error).toContain(
      "cancelled already",
    );
  });
});

describe("reports and tracking", () => {
  it("nothing is never -0 in the money report", async () => {
    const r = await call(owner, "GET", "/reports/money");
    for (const row of r.data.rows) expect(Object.is(row.refunds, -0)).toBe(false);
  });
  it("Not picked up: the dates are not shown", async () => {
    expect((await call(owner, "GET", "/reports/not_picked_up")).data.noDates).toBe(true);
  });
  it("Home shows the first steps only before the first shipment", async () => {
    expect((await call(owner, "GET", "/dashboard")).data.setup).toBeNull();
  });
  const tracking = (enabled: boolean) => call(sa, "POST", "/features", { key: "tracking", enabled, confirm: true });
  afterAll(() => tracking(true));
  it("tracking off: the message has no link to it", async () => {
    await tracking(false);
    const s = await mustSave(counter);
    await expect
      .poll(() => testDb.messageLog.count({ where: { shipmentId: s.id, kind: "SAVED_SENDER" } }), { timeout: 10_000 })
      .toBe(1);
    const m = await testDb.messageLog.findFirstOrThrow({ where: { shipmentId: s.id, kind: "SAVED_SENDER" } });
    expect(m.body).toContain(s.code);
    expect(m.body).not.toContain("/t/");
    expect(m.body).not.toContain("Track");
  });
});
