// Bugs found in the second part of the bug hunt of 30 Dec 2026 (see docs/DECISIONS.md). Twilio and Telegram are FAKE.
import { createHmac } from "crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BASE, PHONES, branch, call, login, mustSave, payType, randomPhone, readyItem, shipment } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

const TOKEN = "7123456789:AAHhunt7_token-abcdefghijklmnopqrst12";
const cron = () => fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
let admin: string;

beforeAll(async () => {
  await startFakeTwilio();
  admin = await login(PHONES.superAdmin);
});
afterAll(async () => {
  fake.mode = "ok";
  fake.updates = [];
  fake.movedGroups = {};
  await call(admin, "DELETE", "/settings/telegram");
  await stopFakeTwilio();
});

describe("messages", () => {
  it("a message that fails is tried again 3 times, and only then the branch is told", async () => {
    const to = randomPhone("+2519");
    const row = await testDb.messageLog.create({
      data: { to, body: "x", kind: "TEST", status: "FAILED", tries: 1, nextTryAt: new Date(0) },
    });
    const now = () => testDb.messageLog.findUniqueOrThrow({ where: { id: row.id } });
    const told = () => testDb.alert.count({ where: { type: "message_failed", body: { contains: to } } });
    fake.mode = "fail";
    for (const [tries, minutes, alerts] of [
      [2, 10, 0],
      [3, 30, 0],
      [4, 60, 1],
    ]) {
      await testDb.messageLog.update({ where: { id: row.id }, data: { nextTryAt: new Date(0) } });
      await cron();
      const m = await now();
      expect(m).toMatchObject({ status: "FAILED", tries });
      expect(Math.round((+m.nextTryAt! - Date.now()) / 60_000)).toBe(minutes);
      expect(await told()).toBe(alerts);
    }
    await testDb.messageLog.update({ where: { id: row.id }, data: { nextTryAt: new Date(0) } });
    await cron();
    expect((await now()).tries).toBe(4);
    fake.mode = "ok";
  });

  it("a wrong phone number is not tried again: the branch is told at once", async () => {
    const to = randomPhone("+2519");
    const row = await testDb.messageLog.create({
      data: { to, body: "x", kind: "TEST", status: "FAILED", tries: 1, nextTryAt: new Date(0) },
    });
    fake.mode = "badphone";
    await cron();
    fake.mode = "ok";
    expect(await testDb.messageLog.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({
      status: "FAILED",
      tries: 4,
    });
    expect(await testDb.alert.count({ where: { type: "message_failed", body: { contains: to } } })).toBe(1);
  });

  it("Twilio says 'not delivered' before our own line is saved: it is not lost", async () => {
    const sid = `SMhunt7${Date.now()}`;
    const form = { MessageSid: sid, MessageStatus: "undelivered", ErrorCode: "63016" };
    const url = `${BASE}/api/v1/messages/status`;
    const text = url + Object.entries(form).sort().flat().join("");
    const sent = fetch(url, {
      method: "POST",
      headers: { "x-twilio-signature": createHmac("sha1", "test-token").update(text).digest("base64") },
      body: new URLSearchParams(form),
    });
    await new Promise((r) => setTimeout(r, 200));
    const row = await testDb.messageLog.create({
      data: { to: randomPhone("+2519"), body: "x", kind: "TEST", status: "SENT", channel: "SMS", providerId: sid },
    });
    expect((await sent).status).toBe(200);
    expect((await testDb.messageLog.findUniqueOrThrow({ where: { id: row.id } })).status).toBe("FAILED");
  });
});

describe("Telegram", () => {
  it("a group gets a new number from Telegram: it still gets the alerts, and the new number is kept", async () => {
    const put = await call(admin, "PUT", "/settings/telegram", {
      token: TOKEN,
      chats: ["5551", "-777"],
      backupChat: "",
    });
    expect(put.status).toBe(200);
    fake.movedGroups = { "-777": -100999 };
    fake.telegram.length = 0;
    expect((await call(admin, "POST", "/watchdog/test-alert")).status).toBe(200);
    expect(fake.telegram.map((t) => t.chat)).toEqual(["5551", "-100999"]);
    expect((await call(admin, "GET", "/settings/telegram")).data).toMatchObject({ chats: ["5551", "-100999"] });
  });

  it("finds a new person also when more than 100 messages wait in the bot", async () => {
    fake.updates = Array.from({ length: 150 }, (_, i) => ({
      update_id: i,
      message: { chat: { id: i < 149 ? 5551 : 6662, type: "private", first_name: i < 149 ? "Ali" : "New person" } },
    }));
    const r = await call(admin, "POST", "/settings/telegram/chats", { token: TOKEN });
    expect(r.data.chats.map((c: { name: string }) => c.name)).toEqual(["Ali", "New person"]);
  });
});

describe("receipt and roles", () => {
  it("the receipt names each way of paying once, and not the money that went back", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { payer: "RECEIVER" });
    const cash = await payType("Cash");
    expect((await call(c, "POST", `/shipments/${s.id}/pay`, { paymentTypeId: cash.id })).status).toBe(200);
    const receipt = async () =>
      (await fetch(`${BASE}/print/${s.id}?doc=receipt`, { headers: { cookie: `cms_session=${c}` } })).text();
    // More money the same way, like after a new price.
    const first = await testDb.payment.findFirstOrThrow({ where: { shipmentId: s.id } });
    const { id: _id, at: _at, ...copy } = first;
    await testDb.payment.create({ data: { ...copy, amount: 50 } });
    const text = (await receipt()).replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, "|");
    expect(text).toContain("Paid with: Cash|");
    // All of it went back.
    const { paidAmount } = await shipment(s.id);
    await testDb.payment.create({ data: { ...copy, amount: -paidAmount } });
    expect(await receipt()).not.toContain("Paid with");
  });

  it("the super admin cannot take the super admin role from themselves", async () => {
    const me = await testDb.user.findUniqueOrThrow({ where: { phone: PHONES.superAdmin } });
    const owner = await testDb.role.findFirstOrThrow({ where: { key: "owner" } });
    const change = (roleId: string) => call(admin, "PATCH", `/users/${me.id}`, { roleId });
    expect(await change(owner.id)).toMatchObject({ status: 400, data: { field: "roleId" } });
    expect((await testDb.user.findUniqueOrThrow({ where: { id: me.id } })).roleId).toBe(me.roleId);
    expect((await change(me.roleId)).status).toBe(200); // the form sends the same role again
  });
});

it("copy prices: the same route, or a route with no prices, is not called copied", async () => {
  const owner = await login(PHONES.owner);
  const a = (await branch("Bole")).cityId;
  const b = (await branch("Dire Dawa Center")).cityId;
  const copy = (sourceFrom: string, sourceTo: string) =>
    call(owner, "POST", "/prices/copy", { fromCityId: a, toCityId: b, sourceFrom, sourceTo });
  expect((await copy(a, b)).status).toBe(400);
  expect((await copy(a, a)).status).toBe(400); // no prices there
});

it('"Return it" for an item that nobody picked up also closes the "Return" question of the branch', async () => {
  const s = await readyItem();
  const m = await login(PHONES.direManager);
  const ask = await call(m, "POST", "/requests", { type: "RETURN", shipmentId: s.id, reason: "Nobody came" });
  expect(ask.status).toBe(200);
  const q = await testDb.ownerRequest.create({
    data: {
      type: "NOT_PICKED_UP",
      shipmentId: s.id,
      branchId: ask.data.request.branchId,
      reason: "Not picked up after 14 days.",
      askedById: "system",
      askedByName: "System",
    },
  });
  const yes = await call(await login(PHONES.owner), "POST", `/requests/${q.id}`, { answer: "YES", decision: "RETURN" });
  expect(yes.status).toBe(200);
  const after = await testDb.ownerRequest.findUniqueOrThrow({ where: { id: ask.data.request.id } });
  expect(after).toMatchObject({ status: "YES", answeredBy: "System" });
});
