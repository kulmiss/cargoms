// Customer loyalty rewards: every Xth shipment of a sender gets the % of their level.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, login, PHONES, saveItem, shipment, randomPhone, payType, branch } from "./helpers";
import { testDb } from "./db";
import type { LoyaltyLevel, MoneyLoyalty, ReportRow, Role } from "./types";

const LEVELS = [
  { name: "Bronze", from: 1, percent: 10, color: "bronze" },
  { name: "Silver", from: 5, percent: 20, color: "silver" },
];
const ON = { on: true, every: 3, levels: LEVELS };
const OFF = { ...ON, on: false };

async function setLoyalty(v: unknown) {
  const o = await login(PHONES.owner);
  return call(o, "PATCH", "/settings", { loyalty: v });
}
const lookup = async (token: string, phone: string) =>
  (
    await call(
      token,
      "GET",
      `/customers/lookup?role=sender&phone=${encodeURIComponent(phone)}&branchId=${(await branch("Bole")).id}`,
    )
  ).data;
const send = (token: string, phone: string, loyalty?: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  saveItem(token, { extra: { sender: { phone, name: "Loyal Customer" }, ...(loyalty ? { loyalty } : {}), ...extra } });
const customerOf = (phone: string) =>
  testDb.customer.findFirst({
    where: { phone: { endsWith: phone.slice(1) } },
    select: { loyaltyCount: true, loyaltyUsed: true },
  });

describe("loyalty rewards", () => {
  beforeAll(async () => {
    expect((await setLoyalty(ON)).status).toBe(200);
  });
  afterAll(async () => {
    await setLoyalty(OFF);
  });

  it("only the owner can change it, and crazy numbers are refused", async () => {
    const c = await login(PHONES.boleCounter);
    expect((await call(c, "PATCH", "/settings", { loyalty: ON })).status).toBe(403);
    const m = await login(PHONES.boleManager);
    expect((await call(m, "PATCH", "/settings", { loyalty: ON })).status).toBe(403);
    for (const bad of [
      { ...ON, levels: [{ ...LEVELS[0], percent: 51 }] },
      { ...ON, levels: [{ ...LEVELS[0], percent: 99 }] },
      { ...ON, levels: [{ ...LEVELS[0], percent: 0 }] },
      { ...ON, levels: [{ ...LEVELS[0], percent: 10.5 }] },
      { ...ON, every: 1 },
      { ...ON, every: 0 },
      { ...ON, levels: [LEVELS[0], { ...LEVELS[1], name: "bronze" }] },
      { ...ON, levels: [LEVELS[0], { ...LEVELS[1], from: 1 }] },
      { ...ON, levels: [{ ...LEVELS[0], color: "orange" }] },
      { ...ON, levels: [{ ...LEVELS[0], color: "red;background:url(x)" }] },
      { ...ON, levels: [] },
      { ...ON, levels: Array.from({ length: 11 }, (_, i) => ({ ...LEVELS[0], name: `L${i}`, from: i + 1 })) },
    ]) {
      const r = await setLoyalty(bad);
      expect(r.status, JSON.stringify(bad)).toBe(400);
      expect(r.data.error).toBeTruthy();
    }
    // Levels are kept sorted.
    expect((await setLoyalty({ ...ON, levels: [LEVELS[1], LEVELS[0]] })).status).toBe(200);
    const o = await login(PHONES.owner);
    expect((await call(o, "GET", "/settings")).data.settings.loyalty.levels.map((l: LoyaltyLevel) => l.name)).toEqual([
      "Bronze",
      "Silver",
    ]);
  });

  it("every 3rd shipment gets the discount; the worker sees the count and the next reward", async () => {
    const c = await login(PHONES.boleCounter);
    const phone = randomPhone();
    let info = (await lookup(c, phone)).loyalty;
    expect(info).toMatchObject({ on: true, count: 0, no: 1, ready: false, moreAfterThis: 2, morePercent: 10 });
    for (let i = 1; i <= 2; i++) {
      const r = await send(c, phone, { expectPercent: 0 });
      expect(r.status).toBe(200);
      expect(r.data.loyalty).toMatchObject({ no: i, percent: 0, discount: 0 });
    }
    info = (await lookup(c, phone)).loyalty;
    expect(info).toMatchObject({
      count: 2,
      no: 3,
      ready: true,
      percent: 10,
      level: { name: "Bronze", color: "bronze" },
    });
    // The customers list shows the green "10% off" badge too.
    const o = await login(PHONES.owner);
    const row = (await call(o, "GET", `/customers?q=${phone.slice(1)}`)).data.customers[0];
    expect(row.loyalty).toEqual({ count: 2, level: "Bronze", color: "bronze", ready: true, percent: 10 });

    // The worker saw the old price (no discount): stop, and do not count it.
    const stale = await send(c, phone, { expectPercent: 0 });
    expect(stale.status).toBe(409);
    expect(stale.data.error).toMatch(/10% loyalty discount/);
    expect(await customerOf(phone)).toEqual({ loyaltyCount: 2, loyaltyUsed: 0 });

    const r = await send(c, phone, { expectPercent: 10 });
    expect(r.status).toBe(200);
    const sh = await shipment(r.data.shipment.id);
    expect(sh.loyaltyNo).toBe(3);
    expect(sh.loyaltyPercent).toBe(10);
    expect(sh.loyaltyDiscount).toBe(Math.round(sh.subtotal * 10) / 100);
    expect(sh.total).toBe(Math.round((sh.subtotal - sh.loyaltyDiscount) * 100) / 100);
    expect(sh.paidAmount).toBe(sh.total); // the payment (money check) is the lower price
    expect(sh.senderLoyalty).toMatchObject({ count: 3, level: "Bronze" });
    expect(await customerOf(phone)).toEqual({ loyaltyCount: 3, loyaltyUsed: 1 });
    // 4th: nothing. 5th: Silver level, but not a 3rd -> nothing. 6th: 20%.
    expect((await send(c, phone, { expectPercent: 0 })).data.loyalty.percent).toBe(0);
    expect((await lookup(c, phone)).loyalty).toMatchObject({ no: 5, ready: false, moreAfterThis: 1, morePercent: 20 });
    expect((await send(c, phone, { expectPercent: 0 })).data.loyalty.percent).toBe(0);
    expect((await send(c, phone, { expectPercent: 20 })).data.loyalty).toMatchObject({ no: 6, percent: 20 });
  });

  it("only workers with the right can remove it, with a reason; the next shipment gets it", async () => {
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const phone = randomPhone();
    await send(c, phone, { expectPercent: 0 });
    await send(c, phone, { expectPercent: 0 });
    expect((await send(c, phone, { expectPercent: 10, remove: true, removeReason: "customer said no" })).status).toBe(
      403,
    );
    expect((await send(m, phone, { expectPercent: 10, remove: true })).status).toBe(400);
    expect((await send(m, phone, { expectPercent: 10, remove: true, removeReason: "x" })).status).toBe(400);
    expect(await customerOf(phone)).toEqual({ loyaltyCount: 2, loyaltyUsed: 0 }); // refused saves do not count
    const r = await send(m, phone, { expectPercent: 10, remove: true, removeReason: "Paid by company" });
    expect(r.status).toBe(200);
    const sh = await shipment(r.data.shipment.id);
    expect(sh).toMatchObject({
      loyaltyNo: 3,
      loyaltyDiscount: 0,
      loyaltyUsed: false,
      loyaltyRemoved: "Paid by company",
    });
    expect(sh.total).toBe(sh.subtotal);
    // The 4th gets it now.
    expect((await lookup(c, phone)).loyalty).toMatchObject({ no: 4, ready: true, percent: 10 });
    expect((await send(c, phone, { expectPercent: 10 })).data.loyalty).toMatchObject({ no: 4, percent: 10 });
    // Nothing to remove when no reward is ready.
    expect((await send(m, phone, { expectPercent: 0, remove: true, removeReason: "no reason" })).status).toBe(400);
    // Activity log has the removal.
    const o = await login(PHONES.owner);
    const log = await call(o, "GET", `/activity?q=${encodeURIComponent(r.data.shipment.code)}`);
    expect(JSON.stringify(log.data)).toMatch(/Removed the 10% loyalty discount/);
  });

  it("a cancelled shipment does not count, and its reward comes back once", async () => {
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const phone = randomPhone();
    await send(c, phone, { expectPercent: 0 });
    await send(c, phone, { expectPercent: 0 });
    const third = await send(c, phone, { expectPercent: 10 });
    expect(await customerOf(phone)).toEqual({ loyaltyCount: 3, loyaltyUsed: 1 });
    expect(
      (await call(m, "POST", `/shipments/${third.data.shipment.id}/cancel`, { reason: "customer changed mind" }))
        .status,
    ).toBe(200);
    expect(await customerOf(phone)).toEqual({ loyaltyCount: 2, loyaltyUsed: 0 });
    // Cancel again: nothing changes.
    expect((await call(m, "POST", `/shipments/${third.data.shipment.id}/cancel`, { reason: "again" })).status).not.toBe(
      200,
    );
    expect(await customerOf(phone)).toEqual({ loyaltyCount: 2, loyaltyUsed: 0 });
    // The next one is the 3rd again and gets the reward.
    expect((await send(c, phone, { expectPercent: 10 })).data.loyalty).toMatchObject({ no: 3, percent: 10 });
    // Cancel a normal (old) one: no second reward for the same 3rd.
    const fourth = await send(c, phone, { expectPercent: 0 });
    expect(
      (await call(m, "POST", `/shipments/${fourth.data.shipment.id}/cancel`, { reason: "wrong item" })).status,
    ).toBe(200);
    expect(await customerOf(phone)).toEqual({ loyaltyCount: 3, loyaltyUsed: 1 });
    expect((await lookup(c, phone)).loyalty).toMatchObject({ no: 4, ready: false });
  });

  it("two saves at the same moment get different numbers, and only one discount", async () => {
    const c = await login(PHONES.boleCounter);
    const c2 = await login(PHONES.boleManager);
    const phone = randomPhone();
    await send(c, phone, { expectPercent: 0 });
    // 2nd and 3rd at the same time, with no expected % (like an old app).
    const [a, b] = await Promise.all([send(c, phone), send(c2, phone)]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect([a.data.loyalty.no, b.data.loyalty.no].sort()).toEqual([2, 3]);
    expect([a.data.loyalty.percent, b.data.loyalty.percent].sort()).toEqual([0, 10]);
    expect(await customerOf(phone)).toEqual({ loyaltyCount: 3, loyaltyUsed: 1 });
  });

  it("the manager's discount and the loyalty discount together cannot be more than the price", async () => {
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const phone = randomPhone();
    await send(c, phone, { expectPercent: 0 });
    await send(c, phone, { expectPercent: 0 });
    const price = (await shipment((await send(c, phone, { expectPercent: 10 })).data.shipment.id)).subtotal; // 3rd used
    await send(c, phone, { expectPercent: 0 });
    await send(c, phone, { expectPercent: 0 });
    // 6th: 20% off. A discount of 90% of the price is too much now.
    const tooMuch = await send(
      m,
      phone,
      { expectPercent: 20 },
      { discount: Math.round(price * 0.9), discountReason: "friend" },
    );
    expect(tooMuch.status).toBe(400);
    expect(tooMuch.data.error).toMatch(/together/);
    expect(await customerOf(phone)).toEqual({ loyaltyCount: 5, loyaltyUsed: 1 });
    const ok = await send(m, phone, { expectPercent: 20 }, { discount: 1, discountReason: "friend" });
    expect(ok.status).toBe(200);
    const sh = await shipment(ok.data.shipment.id);
    expect(sh.total).toBe(Math.round((sh.subtotal - sh.loyaltyDiscount - 1) * 100) / 100);
  });

  it("receiver pays: the receiver pays the lower price at pickup", async () => {
    const c = await login(PHONES.boleCounter);
    const phone = randomPhone();
    await send(c, phone, { expectPercent: 0 });
    await send(c, phone, { expectPercent: 0 });
    const r = await saveItem(c, {
      payer: "RECEIVER",
      extra: { sender: { phone, name: "Loyal Customer" }, loyalty: { expectPercent: 10 } },
    });
    expect(r.status).toBe(200);
    const sh = await shipment(r.data.shipment.id);
    expect(sh.loyaltyDiscount).toBeGreaterThan(0);
    expect(sh.total).toBe(Math.round((sh.subtotal - sh.loyaltyDiscount) * 100) / 100);
    expect(sh.paidAmount).toBe(0);
  });

  it("report, money check and customers list show it", async () => {
    const o = await login(PHONES.owner);
    const rep = await call(o, "GET", "/reports/loyalty");
    expect(rep.status).toBe(200);
    expect(
      rep.data.rows.some((r: ReportRow) => r.percent === "0% (removed)" && /Paid by company/.test(String(r.why))),
    ).toBe(true);
    expect(rep.data.rows.some((r: ReportRow) => !r._total && Number(r.discount) > 0)).toBe(true);
    expect(rep.data.rows.filter((r: ReportRow) => r._total).length).toBeGreaterThan(0);
    const xlsx = await fetch(
      `${process.env.TEST_BASE_URL ?? "http://localhost:3100"}/api/v1/reports/loyalty?format=xlsx`,
      { headers: { authorization: `Bearer ${o}` } },
    );
    expect(xlsx.status).toBe(200);
    const pdf = await fetch(
      `${process.env.TEST_BASE_URL ?? "http://localhost:3100"}/api/v1/reports/loyalty?format=pdf`,
      { headers: { authorization: `Bearer ${o}` } },
    );
    expect(pdf.status).toBe(200);
    // A branch manager sees only their branch.
    const m = await login(PHONES.direManager);
    expect((await call(m, "GET", "/reports/loyalty")).data.rows.filter((r: ReportRow) => !r._total).length).toBe(0);

    const bm = await login(PHONES.boleManager);
    const mc = await call(bm, "GET", "/money-check");
    expect(mc.status).toBe(200);
    expect(mc.data.loyalty.find((x: MoneyLoyalty) => x.currency === "ETB")?.amount).toBeGreaterThan(0);

    const list = await call(o, "GET", "/customers?sort=loyalty&order=desc&take=5");
    expect(list.status).toBe(200);
    expect(list.data.customers[0].loyalty.count).toBeGreaterThanOrEqual(6);
    expect(list.data.customers[0].loyalty.level).toBe("Silver");
    expect(list.data.customers[0]).not.toHaveProperty("loyaltyUsed");
  });

  it("when loyalty is off, nothing is counted and an old screen price is stopped", async () => {
    const c = await login(PHONES.boleCounter);
    const phone = randomPhone();
    await send(c, phone, { expectPercent: 0 });
    await send(c, phone, { expectPercent: 0 });
    expect((await setLoyalty(OFF)).status).toBe(200);
    try {
      expect((await lookup(c, phone)).loyalty).toBeUndefined();
      expect((await send(c, phone, { expectPercent: 10 })).status).toBe(409);
      const r = await send(c, phone, { expectPercent: 0 });
      expect(r.status).toBe(200);
      expect(r.data.loyalty).toBeNull();
      expect((await shipment(r.data.shipment.id)).loyaltyNo).toBeNull();
      expect(await customerOf(phone)).toEqual({ loyaltyCount: 2, loyaltyUsed: 0 });
      // Cancelling a shipment that was not counted changes nothing.
      const m = await login(PHONES.boleManager);
      expect((await call(m, "POST", `/shipments/${r.data.shipment.id}/cancel`, { reason: "not counted" })).status).toBe(
        200,
      );
      expect(await customerOf(phone)).toEqual({ loyaltyCount: 2, loyaltyUsed: 0 });
    } finally {
      expect((await setLoyalty(ON)).status).toBe(200);
    }
    // On again: counting goes on from 2.
    expect((await send(c, phone, { expectPercent: 10 })).data.loyalty).toMatchObject({ no: 3, percent: 10 });
  });

  it("the new right is in the ready roles and can be given", async () => {
    const o = await login(PHONES.owner);
    const roles = (await call(o, "GET", "/roles")).data.roles;
    expect(roles.find((r: Role) => r.key === "branch_manager").permissions).toContain("loyalty.remove");
    expect(roles.find((r: Role) => r.key === "counter_worker").permissions).not.toContain("loyalty.remove");
    const cash = await payType("Cash");
    expect(cash).toBeTruthy();
  });
});
