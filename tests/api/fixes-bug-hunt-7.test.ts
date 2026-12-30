// Bugs found in the second part of the bug hunt of 30 Dec 2026 (see docs/DECISIONS.md). Twilio and Telegram are FAKE.
import { createHmac } from "crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BASE, PHONES, call, login, randomPhone } from "./helpers";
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
