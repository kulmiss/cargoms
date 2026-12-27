// Bugs found in round 2 of the bug hunt, 26 Dec 2026 (see docs/DECISIONS.md).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { BASE, PHONES, branch, call, login, mustSave, payType, readyItem, shipment, sleep } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
});
afterAll(stopFakeTwilio);

const cron = () => fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
const until = async <T>(read: () => Promise<T>, ok: (x: T) => boolean) => {
  let x = await read();
  for (let i = 0; i < 40 && !ok(x); i++) {
    await sleep(250);
    x = await read();
  }
  return x;
};
const messages = (shipmentId: string) =>
  testDb.messageLog.findMany({ where: { shipmentId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
/** Give the item another category, so its price changes. Returns the old and the new price. */
async function changePrice(id: string) {
  const m = await login(PHONES.boleManager);
  const old = await shipment(id);
  const other = await testDb.category.findUniqueOrThrow({ where: { name: "Medium box" } });
  const box = { id: old.boxes[0].id, description: "Clothes", declaredValue: 100, categoryId: other.id };
  expect((await call(m, "PATCH", `/shipments/${id}`, { boxes: [box] })).status).toBe(200);
  const now = await shipment(id);
  expect(now.total).toBeGreaterThan(old.total);
  return { old: old.total, now: now.total };
}

describe("money: the amount on the screen must still be right", () => {
  it("money check: a payment that comes while the manager counts stops the confirm", async () => {
    // A day before: other tests may have locked today.
    const b = await branch("Bole");
    const day = "2026-01-05";
    const pay = await testDb.payment.findFirstOrThrow({ where: { branchId: b.id, amount: { gt: 0 } } });
    const { id: _id, at: _at, ...copy } = pay;
    const add = () => testDb.payment.create({ data: { ...copy, amount: 100, dayKey: day } });
    // From an earlier run of this test.
    await testDb.payment.deleteMany({ where: { branchId: b.id, dayKey: day } });
    await testDb.moneyCheck.deleteMany({ where: { branchId: b.id, dayKey: day } });
    await add();
    const m = await login(PHONES.boleManager);
    const read = async () => (await call(m, "GET", `/money-check?day=${day}`)).data;
    type Line = { userId: string; paymentTypeId: string; currency: string; expected: number };
    const save = async (lines: Line[]) => {
      const counted = lines.map((l) => ({ ...l, counted: l.expected }));
      expect((await call(m, "PUT", "/money-check", { day, lines: counted })).status).toBe(200);
      return call(m, "POST", "/money-check/confirm", { day, seen: counted }); // what the screen shows now
    };
    const screen = await read();
    await add();
    const stopped = await save(screen.lines);
    expect(stopped.status).toBe(409);
    expect(stopped.data.error).toContain("The money changed while you were counting");
    const now = await read();
    expect(now.status).toBe("OPEN");
    const done = await save(now.lines);
    expect(done).toMatchObject({ status: 200, data: { hasDiff: false } });
  });

  it("take payment: a price that changed stops the save", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { payer: "RECEIVER" });
    const price = await changePrice(s.id);
    const paymentTypeId = (await payType("Cash")).id;
    const pay = (expectDue: number) => call(c, "POST", `/shipments/${s.id}/pay`, { paymentTypeId, expectDue });
    expect((await pay(price.old)).status).toBe(409);
    expect((await shipment(s.id)).payments).toHaveLength(0);
    expect(await pay(price.now)).toMatchObject({ status: 200, data: { amount: price.now } });
  });

  it("pick up: an amount that changed stops the save", async () => {
    const s = await readyItem({ payer: "RECEIVER" });
    const { total } = await shipment(s.id);
    const w = await login(PHONES.direCounter);
    const payment = { paymentTypeId: (await payType("Cash")).id };
    const give = (expectDue: number) =>
      call(w, "POST", `/shipments/${s.id}/pickup`, { idChecked: true, who: "receiver", payment, expectDue });
    expect((await give(total - 1)).status).toBe(409);
    expect((await shipment(s.id)).status).toBe("READY");
    expect((await give(total)).status).toBe(200);
  });

  it("the receipt says what is still to pay", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { payer: "RECEIVER" });
    const paid = await call(c, "POST", `/shipments/${s.id}/pay`, { paymentTypeId: (await payType("Cash")).id });
    expect(paid.status).toBe(200);
    const receipt = async () =>
      (await fetch(`${BASE}/print/${s.id}?doc=receipt`, { headers: { cookie: `cms_session=${c}` } })).text();
    expect(await receipt()).not.toContain("Still to pay");
    const price = await changePrice(s.id);
    const text = (await receipt()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(text).toContain(`Still to pay ${price.now - price.old} ETB`);
  });

  it("the receipt says who paid, or who must pay", async () => {
    const c = await login(PHONES.boleCounter);
    const receipt = async (id: string) =>
      (await (await fetch(`${BASE}/print/${id}?doc=receipt`, { headers: { cookie: `cms_session=${c}` } })).text())
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ");
    const s = await mustSave(c, { payer: "RECEIVER" });
    expect(await receipt(s.id)).toContain("Receiver pays at pickup NOT PAID");
    const pay = await call(c, "POST", `/shipments/${s.id}/pay`, { paymentTypeId: (await payType("Cash")).id });
    expect(pay.status).toBe(200);
    const text = await receipt(s.id);
    expect(text).toContain(`Paid by receiver ${pay.data.amount} ETB`);
    expect(text).not.toContain("Receiver pays at pickup");
    expect(await receipt((await mustSave(c)).id)).toMatch(/Paid by sender [\d,]+ ETB/);
  });

  it("the receipt shows the kg column only when a box has a weight", async () => {
    const c = await login(PHONES.boleCounter);
    const receipt = async (box: Record<string, unknown>) => {
      const s = await mustSave(c, { box });
      return (await fetch(`${BASE}/print/${s.id}?doc=receipt`, { headers: { cookie: `cms_session=${c}` } })).text();
    };
    expect(await receipt({ weightKg: null })).not.toContain(">kg</th>");
    const html = await receipt({ weightKg: 2.5 });
    expect(html).toContain(">kg</th>");
    expect(html).toContain(">2.5</td>");
  });

  it("the receipt says the item number and its category, and not what is inside", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { boxes: 2, box: { description: "Secret gift" } });
    const html = await (
      await fetch(`${BASE}/print/${s.id}?doc=receipt`, { headers: { cookie: `cms_session=${c}` } })
    ).text();
    const text = html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ");
    expect(text).toContain("Item 1 - Clothes");
    expect(text).toContain("Item 2 - Clothes");
    expect(html).not.toContain("Secret gift");
  });
});

describe("messages", () => {
  it("a failed message is not sent later when the item is cancelled or picked up", async () => {
    fake.mode = "down";
    const cancelled = await mustSave(await login(PHONES.boleCounter));
    const picked = await readyItem();
    const waits = await mustSave(await login(PHONES.boleCounter));
    const ids = [cancelled.id, picked.id, waits.id];
    const failed = (n: number) =>
      until(
        () => testDb.messageLog.count({ where: { shipmentId: { in: ids }, status: "FAILED" } }),
        (x) => x === n,
      );
    expect(await failed(7)).toBe(7); // 2 saved messages for each item, and 1 "ready"
    const m = await login(PHONES.boleManager);
    expect((await call(m, "POST", `/shipments/${cancelled.id}/cancel`, { reason: "Customer left" })).status).toBe(200);
    const w = await login(PHONES.direCounter);
    const give = await call(w, "POST", `/shipments/${picked.id}/pickup`, { idChecked: true, who: "receiver" });
    expect(give.status).toBe(200);
    expect(await failed(8)).toBe(8); // and 1 "picked up"
    fake.mode = "ok";
    await testDb.messageLog.updateMany({ where: { shipmentId: { in: ids } }, data: { nextTryAt: new Date(0) } });
    await cron();
    const left = await failed(0);
    expect(left).toBe(0);
    expect((await messages(cancelled.id)).map((x) => x.status)).toEqual(["OFF", "OFF"]);
    const p = Object.fromEntries((await messages(picked.id)).map((x) => [x.kind, x.status]));
    expect(p).toEqual({ SAVED_SENDER: "OFF", SAVED_RECEIVER: "OFF", READY: "OFF", PICKED_UP: "SENT" });
    expect((await messages(waits.id)).map((x) => x.status)).toEqual(["SENT", "SENT"]);
  });

  it("a new pickup branch: both people are told, and Send again has the new branch", async () => {
    const m = await login(PHONES.direManager);
    const s = await mustSave(await login(PHONES.direCounter), { to: "Bole" });
    const first = await until(
      () => messages(s.id),
      (x) => x.length === 2,
    );
    expect(first.every((x) => x.body.includes("Pick up at Bole"))).toBe(true);
    const to = await branch("Piassa");
    expect((await call(m, "PATCH", `/shipments/${s.id}`, { destBranchId: to.id })).status).toBe(200);
    const all = await until(
      () => messages(s.id),
      (x) => x.length === 4,
    );
    const fresh = all.filter((x) => !first.some((f) => f.id === x.id));
    expect(fresh.map((x) => x.kind).sort()).toEqual(["SAVED_RECEIVER", "SAVED_SENDER"]);
    expect(fresh.every((x) => x.body.includes("Pick up at Piassa"))).toBe(true);
    const again = await call(m, "POST", `/messages/${first[0].id}/resend`);
    expect(again.status).toBe(200);
    const sent = await testDb.messageLog.findUniqueOrThrow({ where: { id: again.data.message.id } });
    expect(sent.body).toContain("Pick up at Piassa");
  });
});

describe("numbers", () => {
  it("Home: the first day of the chart counts the whole day", async () => {
    const o = await login(PHONES.owner);
    const chart = async () => (await call(o, "GET", "/dashboard")).data.chart as { days: string[]; items: number[] };
    const before = await chart();
    const s = await mustSave(await login(PHONES.boleCounter));
    // One minute after midnight in Ethiopia, on the first day of the chart.
    const createdAt = new Date(`${before.days[0]}T00:01:00+03:00`);
    await testDb.shipment.update({ where: { id: s.id }, data: { createdAt } });
    expect((await chart()).items[0]).toBe(before.items[0] + 1);
  });

  it("reports: a trip back is not a new item", async () => {
    const o = await login(PHONES.owner);
    type Row = Record<string, number> & { _total?: boolean };
    const total = async (type: string, key: string) =>
      ((await call(o, "GET", `/reports/${type}`)).data.rows as Row[])
        .filter((r) => r._total)
        .reduce((t, r) => t + r[key], 0);
    const read = async () => ({
      sent: await total("items", "sent"),
      boxes: await total("items", "boxes"),
      profit: await total("profit", "items"),
      smart: ((await call(o, "GET", "/reports/smart")).data.days.values as number[]).reduce((a, b) => a + b, 0),
    });
    const s = await readyItem();
    const before = await read();
    const body = { type: "RETURN", shipmentId: s.id, reason: "Customer asked" };
    const q = await call(await login(PHONES.direManager), "POST", "/requests", body);
    expect((await call(o, "POST", `/requests/${q.data.request.id}`, { answer: "YES" })).status).toBe(200);
    expect(await testDb.shipment.count({ where: { returnOfId: s.id } })).toBe(1);
    expect(await read()).toEqual(before);
  });
});

it("a category name is taken, also with other big and small letters", async () => {
  const o = await login(PHONES.owner);
  const add = (name: string) => call(o, "POST", "/categories", { name, mode: "ITEM" });
  expect((await add("small BOX")).status).toBe(400);
  const made = await add(`Round two ${Date.now()}`);
  expect(made.status).toBe(200);
  const rename = (name: string) => call(o, "PATCH", `/categories/${made.data.category.id}`, { name });
  expect(await rename("SMALL box")).toMatchObject({ status: 400, data: { error: "This category already exists." } });
  expect((await rename(made.data.category.name.toUpperCase())).status).toBe(200);
  expect((await call(o, "PATCH", `/categories/${made.data.category.id}`, { active: false })).status).toBe(200);
});
