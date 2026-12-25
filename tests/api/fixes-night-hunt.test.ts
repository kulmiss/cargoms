// Bugs found in the night bug hunt of 25/26 Dec 2026 (see docs/DECISIONS.md).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  BASE,
  PASSWORD,
  PHONES,
  branch,
  call,
  login,
  mustSave,
  payType,
  randomPhone,
  readyItem,
  scanIn,
  sendToAirport,
  shipment,
  sleep,
  type Res,
} from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
});
afterAll(stopFakeTwilio);

const cron = () => fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
const alerts = (title: string) => testDb.alert.findMany({ where: { title: { contains: title } } });
const feature = async (key: string, enabled: boolean) =>
  expect(
    (await call(await login(PHONES.superAdmin), "POST", "/features", { key, enabled, confirm: true })).status,
  ).toBe(200);
const ask = async (token: string, type: "REFUND" | "RETURN", shipmentId: string) =>
  call(token, "POST", "/requests", { type, shipmentId, reason: "Customer asked" });
const until = async <T>(read: () => Promise<T>, ok: (x: T) => boolean) => {
  let x = await read();
  for (let i = 0; i < 40 && !ok(x); i++) {
    await sleep(250);
    x = await read();
  }
  return x;
};
/** Someone else changes the item (and holds it) while "press" is on its way: both happen at the same moment. */
async function meanwhile<T>(shipmentId: string, change: object, press: () => Promise<T>) {
  let answer: Promise<T> | undefined;
  await testDb.$transaction(
    async (tx) => {
      await tx.shipment.update({ where: { id: shipmentId }, data: change });
      answer = press();
      await sleep(1000);
    },
    { timeout: 15_000 },
  );
  return answer!;
}

describe("1 money given back", () => {
  it("the branch that took the money is told to give it back, with the amount", async () => {
    const s = await readyItem(); // the sender paid at Bole
    const { total } = await shipment(s.id);
    const q = await ask(await login(PHONES.direManager), "REFUND", s.id); // Dire Dawa asks
    expect(q.status).toBe(200);
    const o = await login(PHONES.owner);
    const yes = await call(o, "POST", `/requests/${q.data.request.id}`, { answer: "YES", note: "Say sorry" });
    expect(yes.status).toBe(200);
    const bole = await branch("Bole");
    const [give] = await alerts(`Give money back for ${s.code}`);
    expect(give).toMatchObject({ branchId: bole.id, permission: "payments.take" });
    expect(give.body).toBe(`Give ${total} ETB back to the customer. Your branch took this money.`);
    const [answer] = await alerts(`Answer for ${s.code}`);
    expect(answer.body).toBe(`Bole gives ${total} ETB back to the customer. Say sorry`);
  });

  it("paid in two ways: each part goes back the way it came", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const { total } = await shipment(s.id);
    const first = await testDb.payment.findFirstOrThrow({ where: { shipmentId: s.id } });
    const other = (await testDb.paymentType.findFirstOrThrow({ where: { kind: { not: "CASH" }, active: true } })).id;
    // The price went up later, and the sender paid 40 more another way.
    await testDb.shipment.update({ where: { id: s.id }, data: { total: total + 40, subtotal: total + 40 } });
    const { id: _id, at: _at, ...again } = first;
    await testDb.payment.create({ data: { ...again, amount: 40, paymentTypeId: other } });
    const q = await ask(await login(PHONES.boleManager), "REFUND", s.id);
    const o = await login(PHONES.owner);
    expect((await call(o, "POST", `/requests/${q.data.request.id}`, { answer: "YES" })).status).toBe(200);
    const back = await testDb.payment.findMany({ where: { shipmentId: s.id, amount: { lt: 0 } } });
    expect(Object.fromEntries(back.map((p) => [p.paymentTypeId, Number(p.amount)]))).toEqual({
      [first.paymentTypeId]: -total,
      [other]: -40,
    });
  });

  it("two workers ask at the same moment: one question", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    const t = await login(PHONES.boleManager);
    const all = await Promise.all(Array.from({ length: 6 }, () => ask(t, "REFUND", s.id)));
    expect(all.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await testDb.ownerRequest.count({ where: { shipmentId: s.id } })).toBe(1);
  });
});

describe("2 two things at the same moment", () => {
  it("a cancel makes the refund bigger while the owner says yes to the smaller one: nothing is mixed up", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    const q = (await ask(await login(PHONES.boleManager), "REFUND", s.id)).data.request as { id: string };
    await testDb.ownerRequest.update({ where: { id: q.id }, data: { amount: 5 } }); // a small part, at first
    const o = await login(PHONES.owner);
    let answer: Promise<Res> | undefined;
    await testDb.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ${s.id} FOR UPDATE`;
        answer = call(o, "POST", `/requests/${q.id}`, { answer: "YES" });
        await sleep(1000);
        await tx.ownerRequest.update({ where: { id: q.id }, data: { amount: 100 } });
      },
      { timeout: 15_000 },
    );
    const r = await answer!;
    expect(r.status).toBe(409);
    expect(r.data.error).toContain("The amount just changed to 100 ETB");
    expect(await testDb.payment.count({ where: { shipmentId: s.id, amount: { lt: 0 } } })).toBe(0);
  });

  it("the price changes while the money is taken: the old amount is not taken", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { payer: "RECEIVER" });
    const cash = await payType("Cash");
    const { total } = await shipment(s.id);
    const r = await meanwhile(s.id, { total: total + 50 }, () =>
      call(c, "POST", `/shipments/${s.id}/pay`, { paymentTypeId: cash.id }),
    );
    expect(r.status).toBe(409);
    expect((await shipment(s.id)).paidAmount).toBe(0);
  });

  it("a batch leaves while its items are changed: nobody sees 'Something went wrong'", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    const m = await login(PHONES.boleManager);
    const dest = await branch("Dire Dawa Center");
    const made = await call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET1", shipmentIds: [s.id] });
    const id = made.data.batch.id as string;
    let answer: Promise<Res> | undefined;
    // The same locks as "take items out": first the batch, then the item.
    await testDb.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT id FROM "Batch" WHERE id = ${id} FOR UPDATE`;
        answer = call(m, "POST", `/batches/${id}/status`, { to: "AT_AIRPORT" });
        await sleep(1000);
        await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ${s.id} FOR UPDATE`;
      },
      { timeout: 15_000 },
    );
    expect((await answer!).status).toBe(200);
  });

  it("an airport scan never moves a READY item back to Arrived", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    await sendToAirport([s.id]);
    const w = await login(PHONES.direCounter);
    // With the ready time, like the real system: other tests open this item too.
    const r = await meanwhile(s.id, { status: "READY", readyAt: new Date() }, () =>
      call(w, "POST", "/scan", { text: `${s.code}-1`, step: "AIRPORT_IN" }),
    );
    expect(r.status).toBe(200);
    expect((await shipment(s.id)).status).toBe("READY");
  });

  it("two small choices saved at the same moment both stay", async () => {
    const t = await login(PHONES.piassaCounter);
    for (let i = 0; i < 5; i++) {
      const keys = Array.from({ length: 6 }, (_, k) => `night_${k}`);
      await Promise.all(keys.map((k) => call(t, "PATCH", "/me/prefs", { [k]: i })));
      const u = await testDb.user.findFirstOrThrow({ where: { phone: PHONES.piassaCounter } });
      expect(keys.map((k) => (u.prefs as Record<string, unknown>)[k])).toEqual(keys.map(() => i));
    }
  });
});

describe("3 a free item", () => {
  it("receiver pays, 100% discount: it is not in the unpaid list", async () => {
    const m = await login(PHONES.boleManager);
    const price = (await shipment((await mustSave(m)).id)).total;
    const s = await mustSave(m, { payer: "RECEIVER", extra: { discount: price, discountReason: "Gift" } });
    expect(await shipment(s.id)).toMatchObject({ total: 0, paid: true });
    const list = await call(m, "GET", `/shipments?unpaid=1&q=${s.code}`);
    expect(list.data.shipments).toHaveLength(0);
  });
});

describe("4 messages", () => {
  const status = (sid: string) =>
    testDb.messageLog.findFirstOrThrow({ where: { providerId: sid }, select: { status: true } });

  it("the phone never got it, after the last try: the branch is told", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    const to = randomPhone("+2519");
    const sid = `SMnight${Date.now()}`;
    await testDb.messageLog.create({
      data: {
        to,
        body: "x",
        kind: "READY",
        status: "SENT",
        channel: "SMS",
        tries: 3,
        providerId: sid,
        shipmentId: s.id,
      },
    });
    const { createHmac } = await import("crypto");
    const form = { MessageSid: sid, MessageStatus: "undelivered", ErrorCode: "30003" };
    const url = `${BASE}/api/v1/messages/status`;
    const text = url + Object.entries(form).sort().flat().join("");
    const sign = createHmac("sha1", "test-token").update(text).digest("base64");
    const r = await fetch(url, {
      method: "POST",
      headers: { "x-twilio-signature": sign },
      body: new URLSearchParams(form),
    });
    expect(r.status).toBeLessThan(300);
    expect((await status(sid)).status).toBe("FAILED");
    expect(await testDb.alert.count({ where: { type: "message_failed", body: { contains: to } } })).toBe(1);
  });

  it("a password code is never tried again later (it could go by WhatsApp, or come too late)", async () => {
    const to = randomPhone("+2519");
    const old = new Date(Date.now() - 10 * 60_000);
    const row = { to, body: "Your code is 123456", kind: "RESET_CODE", tries: 1 };
    await testDb.messageLog.createMany({
      data: [
        { ...row, status: "FAILED", nextTryAt: old },
        { ...row, status: "SENDING", sendingAt: old },
        { ...row, status: "WAITING", createdAt: old },
      ],
    });
    fake.calls.length = 0;
    await cron();
    expect(fake.calls.filter((c) => c.to.includes(to))).toHaveLength(0);
    expect(await testDb.messageLog.count({ where: { to, status: "FAILED" } })).toBe(3);
  });

  it("a wrong receiver phone is fixed: the new phone gets the message, also with Send again", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const rows = () => testDb.messageLog.findMany({ where: { shipmentId: s.id }, orderBy: { createdAt: "asc" } });
    await until(rows, (x) => x.length === 2);
    const phone = randomPhone("+2519");
    const change = (receiver: object) => call(c, "PATCH", `/shipments/${s.id}`, { receiver });
    expect((await change({ phone, name: "Right Person" })).status).toBe(200);
    const now = await until(rows, (x) => x.length === 3);
    expect(now[2]).toMatchObject({ to: phone, kind: "SAVED_RECEIVER" });
    // Only another name: no new message.
    expect((await change({ phone, name: "Right Person Two" })).status).toBe(200);
    const old = now.find((m) => m.kind === "SAVED_RECEIVER")!;
    const m = await login(PHONES.boleManager);
    expect((await call(m, "POST", `/messages/${old.id}/resend`)).status).toBe(200);
    const all = await rows();
    expect(all).toHaveLength(4);
    expect(all[3].to).toBe(phone);
  });
});

describe("5 money check", () => {
  it("one worker has 100 too much, one has 100 too little: this is a difference", async () => {
    const m = await login(PHONES.direManager);
    const dire = await branch("Dire Dawa Center");
    const s = await mustSave(await login(PHONES.boleCounter));
    const cash = await payType("Cash");
    const day = `2025-0${1 + Math.floor(Math.random() * 9)}-${10 + Math.floor(Math.random() * 18)}`;
    await testDb.moneyCheck.deleteMany({ where: { branchId: dire.id, dayKey: day } });
    const workers = await testDb.user.findMany({
      where: { phone: { in: [PHONES.direManager, PHONES.direCounter] } },
      orderBy: { phone: "asc" },
    });
    await testDb.payment.createMany({
      data: workers.map((u) => ({
        shipmentId: s.id,
        branchId: dire.id,
        userId: u.id,
        userName: u.name,
        amount: 500,
        currency: "ETB",
        paymentTypeId: cash.id,
        dayKey: day,
      })),
    });
    const lines = workers.map((u, i) => ({
      userId: u.id,
      paymentTypeId: cash.id,
      currency: "ETB",
      counted: i ? 400 : 600,
    }));
    expect((await call(m, "PUT", "/money-check", { day, lines })).status).toBe(200);
    const r = await call(m, "POST", "/money-check/confirm", { day });
    await testDb.payment.deleteMany({ where: { branchId: dire.id, dayKey: day } });
    expect(r.data).toMatchObject({ ok: true, hasDiff: true });
    const alert = await testDb.alert.findFirstOrThrow({ where: { type: "money_diff", link: { contains: day } } });
    expect(alert.body).toContain(`Cash ETB: the total is right, but ${workers[0].name} +100, ${workers[1].name} -100`);
  });
});

describe("6 flight batches", () => {
  const newBatch = async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    const m = await login(PHONES.boleManager);
    const dest = await branch("Dire Dawa Center");
    const r = await call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET1", shipmentIds: [s.id] });
    return r.data.batch.id as string;
  };
  const read = (id: string) => testDb.batch.findUniqueOrThrow({ where: { id } });

  it("the airline cost always has a money type of the sending country", async () => {
    const id = await newBatch();
    const m = await login(PHONES.boleManager);
    const save = (body: object) => call(m, "PATCH", `/batches/${id}`, body);
    expect((await save({ airlineCost: 900 })).status).toBe(200);
    expect((await read(id)).costCurrency).toBe("ETB");
    expect((await save({ airlineCost: 900, costCurrency: "USD" })).status).toBe(400);
    expect((await save({ airlineCost: null })).status).toBe(200);
    expect((await read(id)).costCurrency).toBeNull();
  });

  it("a driver who is turned off comes off the open trips, and the branch is told", async () => {
    const o = await login(PHONES.owner);
    const roles = (await call(o, "GET", "/roles")).data.roles as { id: string; key: string }[];
    const made = await call(o, "POST", "/users", {
      name: "Night Driver",
      phone: randomPhone("+2519"),
      password: PASSWORD,
      roleId: roles.find((r) => r.key === "driver")!.id,
      branchId: (await branch("Bole")).id,
    });
    expect(made.status).toBe(200);
    const driverId = made.data.user.id as string;
    const id = await newBatch();
    const m = await login(PHONES.boleManager);
    expect((await call(m, "POST", `/batches/${id}/driver`, { side: "OUT", driverId })).status).toBe(200);
    const kept = (await read(id)).driverInId;
    // A new name changes nothing.
    expect((await call(o, "PATCH", `/users/${driverId}`, { name: "Night Driver Two" })).status).toBe(200);
    expect((await read(id)).driverOutId).toBe(driverId);
    expect((await call(o, "PATCH", `/users/${driverId}`, { active: false })).status).toBe(200);
    const b = await read(id);
    expect(b.driverOutId).toBeNull();
    expect(b.driverInId).toBe(kept); // the other driver stays
    expect(await alerts(`Batch ${b.code} needs a new driver`)).toHaveLength(1);
  });
});

describe("7 small ones", () => {
  it("an item code is found without the dash, with a space, or with the box number", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const n = s.code.slice(4);
    for (const q of [`add${n}`, `ADD ${n}`, `${s.code}-1`]) {
      const quick = await call(c, "GET", `/search?q=${encodeURIComponent(q)}`);
      expect(quick.data.shipments.map((x: { code: string }) => x.code)).toEqual([s.code]);
      const list = await call(c, "GET", `/shipments?q=${encodeURIComponent(q)}`);
      expect(list.data.shipments.map((x: { code: string }) => x.code)).toEqual([s.code]);
    }
  });

  it("Mark all as read: also more than 1,000 alerts", async () => {
    const piassa = await branch("Piassa");
    await testDb.alert.createMany({
      data: Array.from({ length: 1500 }, (_, i) => ({ type: "test", title: `Night many ${i}`, branchId: piassa.id })),
    });
    const t = await login(PHONES.piassaCounter);
    expect((await call(t, "POST", "/alerts")).status).toBe(200);
    const left = (await call(t, "GET", "/alerts?count=1")).data.unread;
    await testDb.alert.deleteMany({ where: { title: { startsWith: "Night many" } } });
    expect(left).toBe(0);
  });

  it("not picked up while Refunds and returns is off: the question waits", async () => {
    const s = await readyItem();
    await testDb.shipment.update({ where: { id: s.id }, data: { readyAt: new Date(Date.now() - 90 * 864e5) } });
    await feature("requests", false);
    try {
      await cron();
      const q = await testDb.ownerRequest.findMany({ where: { shipmentId: s.id, type: "NOT_PICKED_UP" } });
      expect(q).toHaveLength(1);
      const last = await testDb.alert.findFirstOrThrow({
        where: { type: "not_picked_up", branchId: null },
        orderBy: { createdAt: "desc" },
      });
      expect(last.link).toBe("/features");
    } finally {
      await feature("requests", true);
    }
  });

  it("money out: a changed form after a lost answer does not say Saved", async () => {
    const m = await login(PHONES.boleManager);
    const cash = await payType("Cash");
    const body = {
      branchId: (await branch("Bole")).id,
      kind: "COST",
      what: "Night tape",
      amount: 10,
      currency: "ETB",
      paymentTypeId: cash.id,
      note: "",
      formKey: `night-${Date.now()}`,
    };
    const first = await call(m, "POST", "/money-out", body);
    expect(first.status).toBe(200);
    expect((await call(m, "POST", "/money-out", body)).data.id).toBe(first.data.id); // the same press again is fine
    expect((await call(m, "POST", "/money-out", { ...body, amount: 20 })).status).toBe(409);
  });
});

describe("8 phone alerts (Telegram)", () => {
  const PHONE = "+251900111333";
  const KEY = "_openProblems";
  const said = (words: string) => fake.telegram.filter((t) => t.chat === "111" && t.text.includes(words)).length;
  const BROKEN = "SMS and WhatsApp are not working";
  const FIXED = "SMS and WhatsApp work again";
  const clean = async () => {
    await testDb.messageLog.deleteMany({ where: { to: PHONE } });
    await testDb.alert.deleteMany({ where: { key: "outside:sms" } });
  };
  /** No message was sent in the last 30 minutes, and 3 failed. */
  const breakIt = async () => {
    await testDb.messageLog.updateMany({
      where: { status: "FAILED" },
      data: { nextTryAt: new Date(Date.now() + 864e5) },
    });
    await testDb.$executeRaw`UPDATE "MessageLog" SET "sentAt" = "sentAt" - interval '1 hour' WHERE "sentAt" > now() - interval '31 minutes'`;
    await testDb.messageLog.createMany({
      data: [1, 2, 3].map(() => ({ to: PHONE, body: "x", kind: "TEST", status: "FAILED", tries: 3 })),
    });
  };
  const fixIt = () =>
    testDb.messageLog.create({ data: { to: PHONE, body: "x", kind: "TEST", status: "SENT", sentAt: new Date() } });
  const check = async () => {
    fake.telegram.length = 0;
    await cron();
  };
  beforeAll(async () => {
    await clean();
    await testDb.setting.deleteMany({ where: { key: KEY } });
  });
  afterAll(clean);

  it("Telegram could not be reached: the alert comes at the next check", async () => {
    await breakIt();
    fake.mode = "down";
    await check();
    fake.mode = "ok";
    await check();
    expect(said(BROKEN)).toBe(1);
    await check();
    expect(said(BROKEN)).toBe(0); // told one time
  });

  it("it breaks again after 'fixed now': told again, but not more than one time in 30 minutes", async () => {
    await fixIt();
    await check();
    expect(said(FIXED)).toBe(1);
    await breakIt();
    await check();
    expect(said(BROKEN)).toBe(0); // only a moment ago
    const row = await testDb.setting.findUniqueOrThrow({ where: { key: KEY } });
    const v = row.value as Record<string, { toldAt: number }>;
    v.sms.toldAt -= 31 * 60_000;
    await testDb.setting.update({ where: { key: KEY }, data: { value: v } });
    await check();
    expect(said(BROKEN)).toBe(1);
  });

  it("the app started again while it was broken: 'fixed now' still comes", async () => {
    await fixIt();
    await check(); // nothing is open now
    const sms = { fixed: `${FIXED}.`, open: true, told: true, toldAt: Date.now() - 3_600_000 };
    await testDb.setting.upsert({
      where: { key: KEY },
      create: { key: KEY, value: { sms } },
      update: { value: { sms } },
    });
    await check();
    expect(said(FIXED)).toBe(1);
  });
});
