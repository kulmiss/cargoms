// Speed hunt (25 Dec 2026): the searches and the message job were made faster. These tests check that they still
// give the right answers.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { call, login, PHONES, mustSave, randomPhone, branch } from "./helpers";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";
import { testDb } from "./db";

type Row = { id: string; name: string; phone: string };
type WithItem = { shipment: { code: string } };
const stamp = Date.now().toString(36);
const cron = () => call(null, "GET", "/cron?force=1", undefined, { authorization: "Bearer test-cron" });

beforeAll(() => startFakeTwilio());
afterAll(async () => {
  fake.waitMs = 0;
  await stopFakeTwilio();
  await testDb.$disconnect();
});

describe("search in refunds and damage reports", () => {
  const sender = { phone: randomPhone(), name: `Speedsender ${stamp}` };
  const receiver = { phone: randomPhone(), name: `Speedreceiver ${stamp}` };
  let code: string;
  beforeAll(async () => {
    const s = await mustSave(await login(PHONES.boleCounter), { extra: { sender, receiver } });
    code = s.code;
    // An item of the same people without a refund question or a damage report. It must never show.
    await mustSave(await login(PHONES.boleCounter), { extra: { sender, receiver } });
    const bole = await branch("Bole");
    await testDb.ownerRequest.create({
      data: {
        type: "REFUND",
        shipmentId: s.id,
        branchId: bole.id,
        reason: "Speed",
        askedById: "x",
        askedByName: "Test",
      },
    });
    await testDb.damageReport.create({
      data: {
        shipmentId: s.id,
        branchId: bole.id,
        boxNumbers: [1],
        note: "Speed",
        photos: [],
        step: "SAVED",
        reportedById: "x",
        reportedByName: "Test",
      },
    });
  });

  for (const [path, key] of [
    ["/requests", "requests"],
    ["/damage", "reports"],
  ] as const) {
    it(`${path}: finds by code, by name and by phone, one time each`, async () => {
      const owner = await login(PHONES.owner);
      for (const q of [
        code,
        code.toLowerCase(),
        sender.name,
        receiver.name.toUpperCase(),
        sender.phone,
        receiver.phone,
      ]) {
        const r = await call(owner, "GET", `${path}?page=1&take=25&q=${encodeURIComponent(q)}`);
        expect(
          r.data[key].map((x: WithItem) => x.shipment.code),
          q,
        ).toEqual([code]);
        expect(r.data.total, q).toBe(1);
      }
      const none = await call(owner, "GET", `${path}?page=1&take=25&q=nobody-${stamp}`);
      expect(none.data.total).toBe(0);
    });
  }

  it("another branch does not find them", async () => {
    const other = await login(PHONES.mogadishuCounter);
    expect((await call(other, "GET", `/damage?page=1&q=${code}`)).data.reports).toEqual([]);
  });

  it("messages: finds by code and by phone", async () => {
    const owner = await login(PHONES.owner);
    for (const q of [code, sender.phone]) {
      const r = await call(owner, "GET", `/messages?q=${q}`);
      expect(r.data.total, q).toBeGreaterThan(0);
      expect(r.data.messages).toHaveLength(r.data.total);
    }
    expect((await call(owner, "GET", `/messages?q=nobody${stamp}`)).data.total).toBe(0);
  });
});

describe("customers of one branch", () => {
  const base = `Speedbranch ${stamp}`;
  const people = ["C", "A", "B"].map((x) => ({ phone: randomPhone(), name: `${base} ${x}` }));
  beforeAll(async () => {
    const bole = await login(PHONES.boleCounter);
    for (const p of people) await mustSave(bole, { extra: { sender: p } });
    // This person sends only from Piassa to Mekelle: Bole must not see them.
    await mustSave(await login(PHONES.piassaCounter), {
      to: "Mekelle Center",
      extra: { sender: { phone: randomPhone(), name: `${base} Hidden` } },
    });
  });
  const q = `q=${encodeURIComponent(base)}`;

  it("list: only the own customers, sorted, page by page, with the right total", async () => {
    const t = await login(PHONES.boleCounter);
    const names = async (p: string) => {
      const r = (await call(t, "GET", `/customers?${q}&${p}`)).data;
      expect(r.total).toBe(3);
      return r.customers.map((c: Row) => c.name.slice(base.length + 1)).join("");
    };
    expect(await names("sort=name&order=asc&take=25")).toBe("ABC");
    expect(await names("sort=name&order=desc&take=25")).toBe("CBA");
    expect(await names("sort=name&order=asc&page=2&take=2")).toBe("C");
    expect(await names("take=25")).toBe("BAC"); // newest first
    expect(await names("page=9&take=25")).toBe(""); // too far: no rows, but still the right total
    expect((await call(t, "GET", "/customers?sort=updated")).status).toBe(400);
  });

  it("quick search: only the own customers, also as the receiver", async () => {
    const find = async (phone: string, text: string) =>
      (await call(await login(phone), "GET", `/search?q=${encodeURIComponent(text)}`)).data.customers as Row[];
    expect((await find(PHONES.boleCounter, base)).map((c) => c.name).sort()).toEqual(people.map((p) => p.name).sort());
    expect((await find(PHONES.piassaCounter, base)).map((c) => c.name)).toEqual([`${base} Hidden`]);
    expect(await find(PHONES.boleCounter, people[0].phone)).toHaveLength(1);
    const receiver = { phone: randomPhone(), name: `Speedgets ${stamp}` };
    await mustSave(await login(PHONES.boleCounter), { extra: { receiver } });
    expect(await find(PHONES.direCounter, receiver.name)).toHaveLength(1);
    expect(await find(PHONES.piassaCounter, receiver.name)).toHaveLength(0);
  });
});

describe("the bell", () => {
  it("counts new alerts, stops at 100, and is 0 after 'Mark all as read'", async () => {
    const t = await login(PHONES.owner);
    const count = async () => (await call(t, "GET", "/alerts?count=1")).data.unread;
    while ((await count()) > 0) await call(t, "POST", "/alerts");
    const make = (n: number) =>
      testDb.alert.createMany({ data: Array.from({ length: n }, () => ({ type: "test", title: `Speed ${stamp}` })) });
    await make(3);
    expect(await count()).toBe(3);
    await make(120);
    expect(await count()).toBe(100);
    expect((await call(t, "GET", "/alerts")).data.unread).toBe(123);
    await call(t, "POST", "/alerts");
    expect(await count()).toBe(0);
    await testDb.alert.deleteMany({ where: { title: `Speed ${stamp}` } });
  });
});

describe("the message job", () => {
  it("sends 5 at the same time, and each message one time", async () => {
    await cron(); // send what other tests left
    const to = Array.from({ length: 12 }, () => `+2519${randomPhone("")}`);
    await testDb.messageLog.createMany({
      data: to.map((x) => ({ kind: "TEST", to: x, body: "speed", status: "FAILED", tries: 1, nextTryAt: new Date(0) })),
    });
    fake.mode = "ok";
    fake.waitMs = 400;
    fake.most = 0;
    fake.calls = [];
    const t0 = Date.now();
    await cron();
    const ms = Date.now() - t0;
    fake.waitMs = 0;
    const got = fake.calls.map((c) => c.to.replace("whatsapp:", "")).filter((x) => to.includes(x));
    expect(got.sort()).toEqual([...to].sort());
    expect(await testDb.messageLog.count({ where: { to: { in: to }, status: "SENT" } })).toBe(12);
    expect(fake.most).toBeGreaterThan(1);
    expect(fake.most).toBeLessThanOrEqual(5);
    expect(ms).toBeLessThan(12 * 400); // one by one needs 4.8 seconds
  });
});

describe("batch page", () => {
  it("still shows how many boxes each waiting item has", async () => {
    const s = await mustSave(await login(PHONES.boleCounter), { boxes: 3 });
    const m = await login(PHONES.boleManager);
    const dire = await branch("Dire Dawa Center");
    const b = (await call(m, "POST", "/batches", { toCityId: dire.cityId })).data.batch;
    const { available } = (await call(m, "GET", `/batches/${b.id}`)).data;
    expect(available.find((x: { id: string }) => x.id === s.id)._count.boxes).toBe(3);
  });
});
