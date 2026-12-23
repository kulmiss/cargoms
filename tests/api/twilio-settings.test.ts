// The super admin types the Twilio keys in Settings > Messages (Twilio).
// Rules we want:
//  - Only the super admin can see or change them. The owner and others get 403.
//  - The token is locked (encrypted) in the database and never written in the activity log.
//  - The super admin sees the full token again (owner's wish).
//  - Keys in Settings win. With no Account SID in Settings, the .env keys are used (like before).
//  - The "Send messages" switch stops all messages, and keeps the keys.
//  - "Send test" uses the keys from Settings.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { call, login, PHONES } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

const SID = "AC" + "1234567890abcdef".repeat(2);
const TOKEN = "settings-token-abc123xyz";
const empty = { SAVED_SENDER: "", SAVED_RECEIVER: "", READY: "", PICKED_UP: "" };
const keys = {
  on: true,
  accountSid: SID,
  authToken: TOKEN,
  smsFrom: "+15005550099",
  whatsappFrom: "",
  templates: empty,
};
const backToEnv = { on: true, accountSid: "", authToken: "", smsFrom: "", whatsappFrom: "", templates: empty };

beforeAll(() => startFakeTwilio());
afterAll(async () => {
  await call(await login(PHONES.superAdmin), "PUT", "/settings/twilio", backToEnv);
  await stopFakeTwilio();
});

describe("Twilio keys in Settings", () => {
  it("only the super admin can see or change them", async () => {
    for (const who of [PHONES.owner, PHONES.boleManager, PHONES.boleCounter]) {
      const t = await login(who);
      expect((await call(t, "GET", "/settings/twilio")).status, who).toBe(403);
      expect((await call(t, "PUT", "/settings/twilio", keys)).status, who).toBe(403);
    }
    // The normal settings (the owner can read them) never have the Twilio keys.
    const s = await call(await login(PHONES.owner), "GET", "/settings");
    expect(s.status).toBe(200);
    expect(JSON.stringify(s.data)).not.toMatch(/test-token|twilio/i);
  });

  it("at the start the keys come from the .env file. The super admin sees them, but never the token itself", async () => {
    const r = await call(await login(PHONES.superAdmin), "GET", "/settings/twilio");
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({
      on: true,
      source: "env",
      accountSid: "ACtest",
      authToken: "",
      hasToken: true,
      canSave: true,
    });
    expect(JSON.stringify(r.data)).not.toContain("test-token");
  });

  it("wrong keys are refused with a clear message", async () => {
    const sa = await login(PHONES.superAdmin);
    const bad = [
      { ...keys, accountSid: "XX123" },
      { ...keys, authToken: "" },
      { ...keys, smsFrom: "", whatsappFrom: "" },
      { ...keys, smsFrom: "12345" },
      { ...keys, templates: { ...empty, READY: "nope" } },
    ];
    for (const b of bad) {
      const r = await call(sa, "PUT", "/settings/twilio", b);
      expect(r.status, JSON.stringify(b)).toBe(400);
      expect(r.data.error).toBeTruthy();
    }
  });

  it("saves the keys: the token is locked in the database and not in the activity log", async () => {
    const sa = await login(PHONES.superAdmin);
    const r = await call(sa, "PUT", "/settings/twilio", keys);
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({
      source: "settings",
      accountSid: SID,
      authToken: "",
      hasToken: true,
      ready: { SMS: true, WHATSAPP: false },
    });
    expect(JSON.stringify(r.data)).not.toContain(TOKEN);
    const row = await testDb.setting.findUnique({ where: { key: "twilio" } });
    expect(JSON.stringify(row?.value)).not.toContain(TOKEN);
    expect((row?.value as { authTokenLocked?: string } | undefined)?.authTokenLocked).toMatch(/^v1:/);
    const logs = await testDb.activityLog.findMany({ where: { entityId: "twilio" } });
    expect(logs.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs, (_k, v) => (typeof v === "bigint" ? String(v) : v))).not.toContain(TOKEN);
  });

  it("Send test uses the keys from Settings", async () => {
    fake.mode = "ok";
    fake.calls.length = 0;
    const r = await call(await login(PHONES.superAdmin), "POST", "/messages/test", { to: "+251911223344" });
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ ok: true, channel: "SMS" });
    const last = fake.calls.at(-1)!;
    expect(last.account).toBe(SID);
    expect(last.auth).toBe(`${SID}:${TOKEN}`);
    expect(last.from).toBe("+15005550099");
  });

  it("the switch OFF stops messages and keeps the keys", async () => {
    const sa = await login(PHONES.superAdmin);
    expect((await call(sa, "PUT", "/settings/twilio", { ...keys, on: false })).status).toBe(200);
    fake.calls.length = 0;
    const t = await call(sa, "POST", "/messages/test", { to: "+251911223344" });
    expect(t.status).toBe(400);
    expect(t.data.error).toMatch(/turned off/);
    expect(fake.calls.length).toBe(0);
    const g = await call(sa, "GET", "/settings/twilio");
    expect(g.data).toMatchObject({ on: false, accountSid: SID, authToken: "", hasToken: true });
  });

  it("S3-2 an empty token keeps the saved token, but only for the same account", async () => {
    const sa = await login(PHONES.superAdmin);
    // Same Account SID and no token typed: the saved token stays, and messages still work.
    const keep = await call(sa, "PUT", "/settings/twilio", { ...keys, authToken: "" });
    expect(keep.status).toBe(200);
    fake.mode = "ok";
    fake.calls.length = 0;
    expect((await call(sa, "POST", "/messages/test", { to: "+251911223344" })).data.ok).toBe(true);
    expect(fake.calls.at(-1)!.auth).toBe(`${SID}:${TOKEN}`);
    // Another account needs its own token: the saved one is never used for it.
    const other = await call(sa, "PUT", "/settings/twilio", {
      ...keys,
      accountSid: "AC" + "9".repeat(32),
      authToken: "",
    });
    expect(other.status).toBe(400);
    expect(other.data.error).toMatch(/Auth Token/);
  });

  it("an empty Account SID goes back to the .env keys", async () => {
    const sa = await login(PHONES.superAdmin);
    const r = await call(sa, "PUT", "/settings/twilio", backToEnv);
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ on: true, source: "env", accountSid: "ACtest" });
    fake.calls.length = 0;
    expect((await call(sa, "POST", "/messages/test", { to: "+251911223344" })).data.ok).toBe(true);
    expect(fake.calls.at(-1)!.account).toBe("ACtest");
  });
});
