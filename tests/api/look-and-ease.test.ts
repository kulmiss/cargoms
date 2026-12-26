// "To do now" on Home, and the late alerts with the branch name (26 Dec 2026, see docs/DECISIONS.md).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BASE, PHONES, branch, call, login, mustSave } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
});
afterAll(stopFakeTwilio);

type Todo = { key: string; count: number; names?: string[]; day?: string };
const todo = async (phone: string) => (await call(await login(phone), "GET", "/dashboard")).data.todo as Todo[];
const one = async (phone: string, key: string) => (await todo(phone)).find((t) => t.key === key);

describe("To do now", () => {
  it("the manager sees items that wait for a batch, with the city. The counter and the owner do not", async () => {
    const before = (await one(PHONES.boleManager, "batch"))?.count ?? 0;
    await mustSave(await login(PHONES.boleCounter));
    const now = await one(PHONES.boleManager, "batch");
    expect(now?.count).toBe(before + 1);
    expect(now?.names).toContain("Dire Dawa");
    expect(await one(PHONES.boleCounter, "batch")).toBeUndefined();
    expect(await one(PHONES.owner, "batch")).toBeUndefined();
  });

  it("a day that nobody confirmed shows for the manager, until it is confirmed", async () => {
    const b = await branch("Bole");
    const day = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
    const pay = await testDb.payment.findFirstOrThrow({ where: { branchId: b.id, amount: { gt: 0 } } });
    const { id: _id, at: _at, ...copy } = pay;
    const extra = await testDb.payment.create({ data: { ...copy, amount: 100, dayKey: day } });
    const where = { branchId_dayKey: { branchId: b.id, dayKey: day } };
    const old = await testDb.moneyCheck.findUnique({ where });
    try {
      await testDb.moneyCheck.upsert({
        where,
        create: { branchId: b.id, dayKey: day, status: "OPEN" },
        update: { status: "OPEN" },
      });
      const row = await one(PHONES.boleManager, "money_past");
      expect(row?.count).toBeGreaterThan(0);
      expect(row!.day! <= day).toBe(true);
      expect(await one(PHONES.boleCounter, "money_past")).toBeUndefined();
      const open = row!.count;
      await testDb.moneyCheck.update({ where, data: { status: "CONFIRMED" } });
      expect((await one(PHONES.boleManager, "money_past"))?.count ?? 0).toBe(open - 1);
    } finally {
      await testDb.payment.delete({ where: { id: extra.id } });
      if (old) await testDb.moneyCheck.update({ where, data: { status: old.status } });
      else await testDb.moneyCheck.delete({ where });
    }
  });

  it("the owner sees questions to answer, and not the same items a second time", async () => {
    const list = await todo(PHONES.owner);
    const waiting = await testDb.ownerRequest.count({ where: { status: "WAITING" } });
    expect(list.find((t) => t.key === "requests")?.count ?? 0).toBe(waiting);
    expect(list.some((t) => t.key === "not_picked")).toBe(false);
  });
});

describe("late items", () => {
  it("the branch alert has the branch name; the owner gets one alert with all branches", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    await testDb.shipment.update({ where: { id: s.id }, data: { createdAt: new Date(Date.now() - 40 * 864e5) } });
    const from = new Date();
    const cron = await fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
    expect(cron.status).toBe(200);
    const made = () => testDb.alert.findMany({ where: { type: "late", createdAt: { gte: from } } });
    await expect.poll(async () => (await made()).filter((a) => !a.branchId).length, { timeout: 15_000 }).toBe(1);
    type Alert = { title: string; body: string; type: string; branchId: string | null };
    const late = async (phone: string) =>
      ((await call(await login(phone), "GET", "/alerts")).data.alerts as Alert[]).filter((a) => a.type === "late");
    const manager = await late(PHONES.boleManager);
    expect(manager[0].title).toMatch(/^Bole: \d+ items? (is|are) late$/);
    const owner = await late(PHONES.owner);
    expect(owner.length).toBeGreaterThan(0);
    expect(owner.every((a) => a.branchId === null)).toBe(true);
    expect(owner[0].body).toMatch(/going to: .+ \(\d+\)/);
  });
});
