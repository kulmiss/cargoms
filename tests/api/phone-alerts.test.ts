// Phone alerts on Telegram (src/modules/outside-alerts). Telegram is FAKE here (tests/api/fake-twilio.ts).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { BASE, call, login, PHONES } from "./helpers";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";
import { testDb } from "./db";
import type { Alert } from "./types";

beforeAll(() => startFakeTwilio());
afterAll(async () => {
  await testDb.messageLog.deleteMany({ where: { to: "+251900111222" } });
  await testDb.alert.deleteMany({ where: { key: { startsWith: "outside:" } } });
  await stopFakeTwilio();
});

const runJobs = () => fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
const said = (words: string) => fake.telegram.some((t) => t.text.includes(words));

describe("phone alerts (Telegram)", () => {
  it("a counter worker cannot send a test alert", async () => {
    const c = await login(PHONES.boleCounter);
    expect((await call(c, "POST", "/watchdog/test-alert")).status).toBe(403);
  });

  it("the owner sends a test alert: every chat gets it", async () => {
    fake.mode = "ok";
    fake.telegram.length = 0;
    const o = await login(PHONES.owner);
    const r = await call(o, "POST", "/watchdog/test-alert");
    expect(r.status).toBe(200);
    expect(fake.telegram.map((t) => t.chat).sort()).toEqual(["111", "222"]);
    expect(fake.telegram[0].text).toContain("this is a test");
    expect((await call(o, "GET", "/watchdog")).data.health.phoneAlerts).toEqual({ telegram: true, heartbeat: false });
  });

  it("Telegram is down: the test alert says so in simple words, nothing crashes", async () => {
    fake.mode = "down";
    const o = await login(PHONES.owner);
    const r = await call(o, "POST", "/watchdog/test-alert");
    expect(r.status).toBe(502);
    expect(r.data.error).toContain("Telegram did not take the message");
    fake.mode = "ok";
  });

  it("SMS stops working: the owner gets ONE alert, then 'fixed now' when it works again", async () => {
    fake.mode = "ok";
    await testDb.alert.deleteMany({ where: { key: "outside:sms" } });
    await testDb.setting.deleteMany({ where: { key: "_openProblems" } }); // nothing was told before
    // Earlier test files leave FAILED messages that are tried again later. The jobs below would send
    // up to 50 of them again (the fake SMS works here), and a SENT message means "SMS works".
    // That made this test fail sometimes, after other test files. Move their next try far away.
    await testDb.messageLog.updateMany({
      where: { status: "FAILED" },
      data: { nextTryAt: new Date(Date.now() + 864e5) },
    });
    // Nothing was sent in the last 30 minutes, and 3 messages failed (all tries used).
    await testDb.$executeRaw`UPDATE "MessageLog" SET "sentAt" = "sentAt" - interval '1 hour' WHERE "sentAt" > now() - interval '31 minutes'`;
    await testDb.messageLog.createMany({
      data: [1, 2, 3].map(() => ({
        to: "+251900111222",
        body: "test",
        kind: "TEST" as const,
        status: "FAILED" as const,
        tries: 3,
        error: "SMS: Server error",
      })),
    });
    fake.telegram.length = 0;
    expect((await runJobs()).status).toBe(200);
    expect(said("SMS and WhatsApp are not working")).toBe(true);
    expect(fake.telegram.filter((t) => t.chat === "111" && t.text.includes("SMS")).length).toBe(1);
    // Next check: still broken, but no second message (it repeats only every 6 hours).
    fake.telegram.length = 0;
    await runJobs();
    expect(said("SMS and WhatsApp are not working")).toBe(false);
    // The bell in the app shows it too.
    const o = await login(PHONES.owner);
    const w = (await call(o, "GET", "/watchdog")).data;
    expect(w.alerts.some((a: Alert) => a.title === "SMS and WhatsApp are not working")).toBe(true);
    // One message is sent again: SMS works.
    await testDb.messageLog.create({
      data: { to: "+251900111222", body: "test", kind: "TEST", status: "SENT", sentAt: new Date(), channel: "SMS" },
    });
    fake.telegram.length = 0;
    await runJobs();
    expect(said("fixed now")).toBe(true);
    expect(said("SMS and WhatsApp work again")).toBe(true);
  });

  it("jobs from outside need the secret", async () => {
    expect((await fetch(`${BASE}/api/v1/cron?force=1`)).status).toBe(401);
  });
});
