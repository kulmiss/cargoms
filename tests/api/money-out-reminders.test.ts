// Branch money out, the profit warning, the pick up reminder and the daily summary.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  BASE,
  call,
  login,
  PHONES,
  branch,
  payType,
  readyItem,
  mustSave,
  sendToAirport,
  shipment,
  sleep,
} from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
});
afterAll(stopFakeTwilio);

const key = () => `test-${Date.now()}-${Math.random()}`;
const cron = () =>
  fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } }).then((r) => r.json());

describe("Money out", () => {
  const cost = async (t: string, extra: Record<string, unknown> = {}) =>
    call(t, "POST", "/money-out", {
      kind: "COST",
      what: "Fuel",
      amount: 250.5,
      currency: "ETB",
      paymentTypeId: (await payType("Cash")).id,
      formKey: key(),
      ...extra,
    });

  it("a cost and money to the bank show in the list, the report and the money check", async () => {
    const m = await login(PHONES.direManager);
    const o = await login(PHONES.owner);
    const dire = await branch("Dire Dawa Center");
    type Row = Record<string, unknown> & { _total?: boolean };
    const left = async () =>
      ((await call(o, "GET", `/reports/branch_money?branchId=${dire.id}`)).data.rows as Row[]).find(
        (r) => !r._total && r.payType === "Cash" && r.currency === "ETB",
      ) ?? { taken: 0, cost: 0, bank: 0, left: 0 };
    const before = await left();
    expect((await cost(m)).status).toBe(200);
    expect((await cost(m, { kind: "BANK", what: "", amount: 100 })).status).toBe(200);
    const after = await left();
    expect(Number(after.cost)).toBeCloseTo(Number(before.cost) + 250.5);
    expect(Number(after.bank)).toBeCloseTo(Number(before.bank) + 100);
    expect(Number(after.left)).toBeCloseTo(Number(after.taken) - Number(after.cost) - Number(after.bank));
    const list = await call(m, "GET", "/money-out");
    expect(list.data.rows[0].what).toBe("Money to the bank");
    expect(list.data.rows.every((r: { branchId: string }) => r.branchId === dire.id)).toBe(true);
    const check = await call(m, "GET", "/money-check");
    expect(check.data.cashOut[0]).toMatchObject({ currency: "ETB", cost: after.cost, bank: after.bank });
    for (const f of ["xlsx", "pdf"])
      expect((await call(o, "GET", `/reports/branch_money?format=${f}`)).status).toBe(200);
  });

  it("two clicks on Save make one line", async () => {
    const m = await login(PHONES.direManager);
    const formKey = key();
    const what = `Two clicks ${formKey}`;
    const all = await Promise.all([1, 2, 3].map(() => cost(m, { formKey, what })));
    expect(new Set(all.map((r) => r.data.id)).size).toBe(1);
    expect(await testDb.moneyOut.count({ where: { what } })).toBe(1);
  });

  it("a wrong line is removed with a reason: it stays in the list but is not counted", async () => {
    const m = await login(PHONES.direManager);
    const sum = async () =>
      (await call(m, "GET", "/money-out")).data.totals.find((t: { currency: string }) => t.currency === "ETB").cost;
    const before = await sum();
    const id = (await cost(m, { what: "Wrong one", amount: 999 })).data.id;
    expect(await sum()).toBeCloseTo(before + 999);
    expect((await call(m, "POST", `/money-out/${id}/remove`, { reason: "" })).status).toBe(400);
    const all = await Promise.all(
      [1, 2].map(() => call(m, "POST", `/money-out/${id}/remove`, { reason: "typed two times" })),
    );
    expect(all.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(await sum()).toBeCloseTo(before);
    const row = (await call(m, "GET", "/money-out")).data.rows.find((r: { id: string }) => r.id === id);
    expect(row.removedReason).toBe("typed two times");
  });

  it("a branch cannot change a line of another day or another branch; the owner can", async () => {
    const m = await login(PHONES.direManager);
    const id = (await cost(m, { what: "Old line" })).data.id;
    expect(
      (await call(await login(PHONES.boleManager), "POST", `/money-out/${id}/remove`, { reason: "not mine" })).status,
    ).toBe(404);
    await testDb.moneyOut.update({ where: { id }, data: { dayKey: "2026-01-05" } });
    expect((await call(m, "POST", `/money-out/${id}/remove`, { reason: "too late" })).status).toBe(400);
    expect(
      (await call(await login(PHONES.owner), "POST", `/money-out/${id}/remove`, { reason: "owner says so" })).status,
    ).toBe(200);
  });

  it("wrong input gets a clear message, and other roles cannot use it", async () => {
    const m = await login(PHONES.direManager);
    const mobile = await testDb.paymentType
      .findFirstOrThrow({ where: { kind: { not: "CASH" }, active: true, country: { code: "ET" } } })
      .catch(() => null);
    const bad: Record<string, unknown>[] = [
      { amount: 0 },
      { amount: -5 },
      { amount: "abc" },
      { what: "" },
      { currency: "USD" },
      { photoUrl: "https://evil.example/x.png" },
      { paymentTypeId: "nope" },
    ];
    if (mobile) bad.push({ kind: "BANK", paymentTypeId: mobile.id });
    for (const b of bad) {
      const r = await cost(m, b);
      expect(r.status, JSON.stringify(b)).toBe(400);
      expect(r.data.error).not.toMatch(/expected|Invalid/);
    }
    const c = await login(PHONES.direCounter);
    expect((await cost(c)).status).toBe(403);
    expect((await call(c, "GET", "/money-out")).status).toBe(403);
    // A manager who sends another branch still writes only in the own branch.
    const other = await cost(m, { branchId: (await branch("Bole")).id, what: "My branch only" });
    const row = await testDb.moneyOut.findUniqueOrThrow({ where: { id: other.data.id } });
    expect(row.branchId).toBe((await branch("Dire Dawa Center")).id);
  });
});

describe("Profit report", () => {
  it("warns when a batch that left has no airline cost", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    const b = await sendToAirport([s.id]);
    const o = await login(PHONES.owner);
    const r = await call(o, "GET", "/reports/profit");
    expect(r.data.warning).toMatch(/no airline cost/);
    expect(r.data.warning).toContain(b.code); // the newest one is named
    for (const f of ["xlsx", "pdf"]) expect((await call(o, "GET", `/reports/profit?format=${f}`)).status).toBe(200);
  });
});

describe("Pick up reminder", () => {
  it("is off at first, then sends one message for each item, only in the day", async () => {
    const o = await login(PHONES.owner);
    const s = await readyItem();
    const young = await readyItem();
    await testDb.shipment.update({ where: { id: s.id }, data: { readyAt: new Date(Date.now() - 5 * 864e5) } });
    const count = (id: string) => testDb.messageLog.count({ where: { shipmentId: id, kind: "REMINDER" } });
    expect((await call(o, "GET", "/settings")).data.settings.reminderDays).toBe(0);
    await cron();
    expect(await count(s.id)).toBe(0);

    // This part runs the job here, not in the test app, so it needs the address of the test database.
    process.env.DATABASE_URL ??=
      process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/cargoms_test";
    const { isDaytime, sendReminders } = await import("@/modules/reminders");
    // The rule itself, at 10:00 and at 23:00 in Ethiopia (run here, so the hour of the test does not matter).
    const day = new Date();
    day.setUTCHours(7, 0, 0, 0); // 10:00 in Ethiopia
    const night = new Date(day.getTime() + 13 * 36e5); // 23:00
    expect([isDaytime("Africa/Addis_Ababa", day), isDaytime("Africa/Addis_Ababa", night)]).toEqual([true, false]);
    expect((await call(o, "PATCH", "/settings", { reminderDays: 3 })).status).toBe(200);
    try {
      await sleep(5100); // settings are kept in memory for 5 seconds
      await sendReminders(night);
      expect(await count(s.id)).toBe(0);
      await Promise.all([sendReminders(day), sendReminders(day)]);
      expect(await count(s.id)).toBe(1);
      expect(await count(young.id)).toBe(0);
      await sendReminders(day);
      expect(await count(s.id)).toBe(1);
      const m = await testDb.messageLog.findFirstOrThrow({ where: { shipmentId: s.id, kind: "REMINDER" } });
      expect(m.to).toBe((await shipment(s.id)).receiver.phone);
      expect(m.body).toContain(s.code);
    } finally {
      await call(o, "PATCH", "/settings", { reminderDays: 0 });
    }
    for (const v of [-1, 2.5, 100, null]) {
      const r = await call(o, "PATCH", "/settings", { reminderDays: v });
      expect(r.status).toBe(400);
      expect(r.data.error).not.toMatch(/expected|Too |reminderDays/);
    }
  });
});

describe("Daily summary on Telegram", () => {
  it("is off at first; when on, it comes one time a day", async () => {
    const o = await login(PHONES.owner);
    const mine = () => fake.telegram.filter((t) => t.text.includes("New items:"));
    await testDb.setting.deleteMany({ where: { key: "_dailySummarySent" } });
    fake.telegram.length = 0;
    await cron();
    expect(mine()).toHaveLength(0);
    expect((await call(o, "PATCH", "/settings", { dailySummary: { on: true, hour: 0 } })).status).toBe(200);
    try {
      await Promise.all([cron(), cron()]);
      await cron();
      expect(
        mine()
          .map((t) => t.chat)
          .sort(),
      ).toEqual(["111", "222"]); // one for each person
      expect(mine()[0].text).toMatch(/Money taken .*ETB/);
      expect(mine()[0].text).toMatch(/Costs: /);
    } finally {
      await call(o, "PATCH", "/settings", { dailySummary: { on: false, hour: 20 } });
      await testDb.setting.deleteMany({ where: { key: "_dailySummarySent" } });
    }
    expect((await call(o, "PATCH", "/settings", { dailySummary: { on: true, hour: 24 } })).status).toBe(400);
  });
});

describe("New items sound", () => {
  it("the small list has only the ids of items on the way to my branch", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    const d = await login(PHONES.direCounter);
    expect((await call(d, "GET", "/incoming/ids")).data.ids).not.toContain(s.id);
    await sendToAirport([s.id]);
    expect((await call(d, "GET", "/incoming/ids")).data.ids).toContain(s.id);
    expect((await call(await login(PHONES.owner), "GET", "/incoming/ids")).data.ids).toEqual([]);
  });
});
