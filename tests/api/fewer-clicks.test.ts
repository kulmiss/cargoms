// Fewer clicks: all waiting items in one batch, last receivers, change all prices, fix a wrong category or weight.
import { describe, it, expect } from "vitest";
import { call, login, PHONES, mustSave, branch, category, payType, shipment, randomPhone } from "./helpers";
import { testDb } from "./db";

describe("A flight batch with all waiting items", () => {
  it("takes every waiting item of this branch and city, and nothing else", async () => {
    const c = await login(PHONES.piassaCounter);
    const m = await login(PHONES.piassaManager);
    const other = await mustSave(await login(PHONES.boleCounter)); // another branch, same city
    const items = [await mustSave(c), await mustSave(c), await mustSave(c)];
    const dest = await branch("Dire Dawa Center");
    const w = await call(m, "GET", "/batches/waiting");
    const group = w.data.waiting.find((x: { toCityId: string }) => x.toCityId === dest.cityId);
    const all = await testDb.shipment.count({
      where: { originBranchId: group.branchId, toCityId: dest.cityId, status: "SAVED", batchId: null },
    });
    expect(group.count).toBe(all);
    const b = await call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET1", allWaiting: true });
    expect(b.status, JSON.stringify(b.data)).toBe(200);
    for (const s of items) expect((await shipment(s.id)).batchId).toBe(b.data.batch.id);
    expect((await shipment(other.id)).batchId).toBeNull();
    const after = await call(m, "GET", "/batches/waiting");
    expect(after.data.waiting.some((x: { toCityId: string }) => x.toCityId === dest.cityId)).toBe(false);
  });
  it("a counter worker cannot see or use it", async () => {
    const c = await login(PHONES.piassaCounter);
    expect((await call(c, "GET", "/batches/waiting")).status).toBe(403);
  });
});

describe("The last receivers of a sender", () => {
  it("gives the newest different receivers, only from my branch", async () => {
    const c = await login(PHONES.boleCounter);
    const sender = { phone: randomPhone(), name: "Regular Sender" };
    const people = ["One", "Two", "Two", "Three"].map((n) => ({
      phone: `09220000${n.length}${n.charCodeAt(0) % 10}`,
      name: `Person ${n}`,
    }));
    for (const receiver of people) await mustSave(c, { extra: { sender, receiver } });
    const r = await call(c, "GET", `/customers/lookup?role=sender&phone=${sender.phone}`);
    expect(r.data.receivers.map((x: { name: string }) => x.name)).toEqual(["Person Three", "Person Two", "Person One"]);
    const elsewhere = await call(
      await login(PHONES.piassaCounter),
      "GET",
      `/customers/lookup?role=sender&phone=${sender.phone}`,
    );
    expect(elsewhere.data.receivers).toEqual([]);
  });
});

describe("Change all prices", () => {
  it("shows first, then saves once; a second click saves nothing", async () => {
    const o = await login(PHONES.owner);
    const small = await category("Small box");
    const body = { percent: 10, roundTo: 1, categoryId: small.id, currency: "USD" };
    const before = await testDb.routePrice.findMany({
      where: { categoryId: small.id, currency: "USD" },
      orderBy: { id: "asc" },
    });
    const rest = await testDb.routePrice.findMany({
      where: { NOT: { categoryId: small.id, currency: "USD" } },
      orderBy: { id: "asc" },
    });
    expect(before.length).toBeGreaterThan(0);
    const look = await call(o, "POST", "/prices/change-all", body);
    expect(look.status).toBe(200);
    expect(look.data.saved).toBe(false);
    expect(
      await testDb.routePrice.findMany({ where: { categoryId: small.id, currency: "USD" }, orderBy: { id: "asc" } }),
    ).toEqual(before);
    const two = await Promise.all(
      [1, 2].map(() => call(o, "POST", "/prices/change-all", { ...body, stamp: look.data.stamp })),
    );
    expect(two.map((r) => r.status).sort()).toEqual([200, 409]);
    const after = await testDb.routePrice.findMany({
      where: { categoryId: small.id, currency: "USD" },
      orderBy: { id: "asc" },
    });
    after.forEach((a, i) =>
      expect(Number(a.amount)).toBe(Math.max(1, Math.floor(Number(before[i].amount) * 1.1 + 0.5))),
    );
    // All other prices are the same as before.
    const rest2 = await testDb.routePrice.findMany({
      where: { NOT: { categoryId: small.id, currency: "USD" } },
      orderBy: { id: "asc" },
    });
    expect(rest2.map((r) => String(r.amount))).toEqual(rest.map((r) => String(r.amount)));
    for (const b of before) await testDb.routePrice.update({ where: { id: b.id }, data: { amount: b.amount } });
  });
  it("only a person who may change prices; bad numbers get a clear message", async () => {
    expect((await call(await login(PHONES.boleManager), "POST", "/prices/change-all", { percent: 5 })).status).toBe(
      403,
    );
    const o = await login(PHONES.owner);
    for (const percent of [0, -95, 900, "x"]) {
      const r = await call(o, "POST", "/prices/change-all", { percent });
      expect(r.status).toBe(400);
      expect(r.data.error).not.toMatch(/expected|Invalid/);
    }
  });
});

describe("Fix a wrong category or weight", () => {
  const box = async (id: string) => (await shipment(id)).boxes[0];
  const paidOf = async (id: string) =>
    (await testDb.payment.findMany({ where: { shipmentId: id } })).reduce((t, p) => t + Number(p.amount), 0);
  /** Two fixed-price categories, one cheap and one expensive, on Bole > Dire Dawa in ETB. */
  async function cats() {
    const dest = await branch("Dire Dawa Center");
    const from = await branch("Bole");
    const p = await testDb.routePrice.findMany({
      where: {
        fromCityId: from.cityId,
        toCityId: dest.cityId,
        currency: "ETB",
        category: { mode: { not: "KG" }, active: true },
      },
      orderBy: { amount: "asc" },
    });
    expect(p.length).toBeGreaterThan(1);
    return { low: p[0], high: p[p.length - 1] };
  }
  const change = (t: string, id: string, b: { id: string }, categoryId: string, extra = {}) =>
    call(t, "PATCH", `/shipments/${id}`, {
      boxes: [{ id: b.id, description: "Clothes", declaredValue: 100, categoryId }],
      ...extra,
    });

  it("price goes up, sender pays: the sender pays the rest now", async () => {
    const { low, high } = await cats();
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const s = await mustSave(c, { box: { categoryId: low.categoryId } });
    const b = await box(s.id);
    expect((await change(c, s.id, b, high.categoryId)).status).toBe(403); // a counter worker may not
    const no = await change(m, s.id, b, high.categoryId);
    expect(no.status).toBe(400);
    expect(no.data.error).toMatch(/Please take/);
    expect(await paidOf(s.id)).toBe(Number(low.amount));
    const cash = await payType("Cash");
    const wrong = await change(m, s.id, b, high.categoryId, { expectTotal: 1, payment: { paymentTypeId: cash.id } });
    expect(wrong.status).toBe(409);
    // Two clicks: the money is taken one time.
    const both = await Promise.all(
      [1, 2].map(() => change(m, s.id, b, high.categoryId, { payment: { paymentTypeId: cash.id } })),
    );
    expect(both.some((r) => r.status === 200)).toBe(true);
    expect(await paidOf(s.id)).toBe(Number(high.amount));
    const now = await shipment(s.id);
    expect(now.total).toBe(Number(high.amount));
    expect(now.paid).toBe(true);
  });

  it("price goes down: the owner is asked for a refund, and after yes the item is still paid", async () => {
    const { low, high } = await cats();
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const s = await mustSave(c, { box: { categoryId: high.categoryId } });
    const r = await change(m, s.id, await box(s.id), low.categoryId);
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect(r.data.price.refund).toBe(Number(high.amount) - Number(low.amount));
    const rq = await testDb.ownerRequest.findFirstOrThrow({ where: { shipmentId: s.id, type: "REFUND" } });
    // While it waits, the price cannot change again.
    expect((await change(m, s.id, await box(s.id), high.categoryId)).status).toBe(400);
    const o = await login(PHONES.owner);
    expect((await call(o, "POST", `/requests/${rq.id}`, { answer: "YES" })).status).toBe(200);
    expect(await paidOf(s.id)).toBe(Number(low.amount));
    expect((await shipment(s.id)).paid).toBe(true);
  });

  it("price goes down, then cancelled: the refund becomes the full money", async () => {
    const { low, high } = await cats();
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const s = await mustSave(c, { box: { categoryId: high.categoryId } });
    await change(m, s.id, await box(s.id), low.categoryId);
    expect((await call(m, "POST", `/shipments/${s.id}/cancel`, { reason: "customer changed mind" })).status).toBe(200);
    const rqs = await testDb.ownerRequest.findMany({ where: { shipmentId: s.id, type: "REFUND" } });
    expect(rqs.map((x) => Number(x.amount))).toEqual([Number(high.amount)]);
    const o = await login(PHONES.owner);
    expect((await call(o, "POST", `/requests/${rqs[0].id}`, { answer: "YES" })).status).toBe(200);
    expect(await paidOf(s.id)).toBe(0);
  });

  it("receiver pays: the receiver pays the new price at pickup, nothing is taken now", async () => {
    const { low, high } = await cats();
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const s = await mustSave(c, { payer: "RECEIVER", box: { categoryId: low.categoryId } });
    const r = await change(m, s.id, await box(s.id), high.categoryId);
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    const now = await shipment(s.id);
    expect([now.total, now.paid, await paidOf(s.id)]).toEqual([Number(high.amount), false, 0]);
  });

  it("a normal change (only the text) does not touch the price or the money", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const b = await box(s.id);
    const before = await shipment(s.id);
    const r = await call(c, "PATCH", `/shipments/${s.id}`, {
      boxes: [{ id: b.id, description: "Shoes", declaredValue: 50 }],
    });
    expect(r.status).toBe(200);
    expect(r.data.price).toBeNull();
    expect((await shipment(s.id)).total).toBe(before.total);
  });
});
