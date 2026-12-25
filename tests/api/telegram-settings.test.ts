// The super admin fills in the Telegram bot in Settings > Telegram. Telegram is FAKE here (fake-twilio.ts).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { call, login, PHONES } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

const TOKEN = "7123456789:AAHsettings_token-abcdefghijklmnop12";
const WRONG = "7000000000:AAHwrong_token-abcdefghijklmnopqrs12";
const good = { token: TOKEN, chats: ["5551", "-100777"], backupChat: "" };

beforeAll(async () => {
  await startFakeTwilio();
  fake.wrongTokens = [WRONG];
});
afterAll(async () => {
  fake.mode = "ok";
  await call(await login(PHONES.superAdmin), "DELETE", "/settings/telegram");
  fake.wrongTokens = [];
  fake.updates = [];
  await stopFakeTwilio();
});

describe("Telegram bot in Settings", () => {
  it("only the super admin can see, change, remove or search", async () => {
    for (const who of [PHONES.owner, PHONES.boleManager, PHONES.boleCounter]) {
      const t = await login(who);
      expect((await call(t, "GET", "/settings/telegram")).status, who).toBe(403);
      expect((await call(t, "PUT", "/settings/telegram", good)).status, who).toBe(403);
      expect((await call(t, "DELETE", "/settings/telegram")).status, who).toBe(403);
      expect((await call(t, "POST", "/settings/telegram/chats", { token: TOKEN })).status, who).toBe(403);
    }
  });

  it("at the start the bot comes from the .env file, and the token is not shown", async () => {
    const r = await call(await login(PHONES.superAdmin), "GET", "/settings/telegram");
    expect(r.data).toMatchObject({ source: "env", hasToken: true, chats: ["111", "222"], ready: true, canSave: true });
    expect(JSON.stringify(r.data)).not.toContain("test-bot");
  });

  it("wrong input is refused with a clear message, and nothing is saved", async () => {
    const sa = await login(PHONES.superAdmin);
    fake.mode = "ok";
    for (const [bad, words] of [
      [{ ...good, token: "hello" }, /not a bot token/],
      [{ ...good, token: "../../x" }, /not a bot token/],
      [{ ...good, token: WRONG }, /does not know this bot token/],
      [{ ...good, chats: [] }, /who gets the messages/],
      [{ ...good, chats: ["my name"] }, /only digits/],
      [{ ...good, backupChat: "-100777" }, /not to a group/],
      [{ ...good, backupChat: "999" }, /must be in the list/],
    ] as const) {
      const r = await call(sa, "PUT", "/settings/telegram", bad);
      expect(r.status, JSON.stringify(bad)).toBe(400);
      expect(r.data.error).toMatch(words);
    }
    expect((await call(sa, "GET", "/settings/telegram")).data.source).toBe("env");
  });

  it("finds who wrote to the bot: each one once, with the name, no channels", async () => {
    const sa = await login(PHONES.superAdmin);
    const ali = { id: 5551, type: "private", first_name: "Ali", last_name: "Nur" };
    fake.updates = [
      { update_id: 1, message: { chat: ali, text: "secret words" } },
      { update_id: 2, message: { chat: ali, text: "hi" } },
      { update_id: 3, my_chat_member: { chat: { id: -100777, type: "supergroup", title: "Office" } } },
      { update_id: 4, channel_post: { chat: { id: -100888, type: "channel", title: "News" } } },
    ];
    const r = await call(sa, "POST", "/settings/telegram/chats", { token: TOKEN });
    expect(r.status).toBe(200);
    expect(r.data.chats).toEqual([
      { id: "5551", name: "Ali Nur", group: false },
      { id: "-100777", name: "Office", group: true },
    ]);
    expect(JSON.stringify(r.data)).not.toContain("secret words");
    expect((await call(sa, "POST", "/settings/telegram/chats", { token: WRONG })).data.error).toMatch(/does not know/);
    fake.mode = "down";
    const down = await call(sa, "POST", "/settings/telegram/chats", { token: TOKEN });
    expect(down.status).toBe(502);
    expect(down.data.error).toMatch(/cannot be reached/);
    expect(down.data.error).not.toContain(TOKEN);
    fake.mode = "ok";
  });

  it("saves: the token is locked in the database, not in the log, and the messages use the new bot", async () => {
    const sa = await login(PHONES.superAdmin);
    const r = await call(sa, "PUT", "/settings/telegram", good);
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ source: "settings", hasToken: true, chats: ["5551", "-100777"], ready: true });
    expect(JSON.stringify(r.data)).not.toContain(TOKEN);
    const row = await testDb.setting.findUnique({ where: { key: "telegram" } });
    expect(JSON.stringify(row?.value)).not.toContain(TOKEN);
    const logs = await testDb.activityLog.findMany({ where: { entityId: "telegram" } });
    expect(logs.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs, (_k, v) => (typeof v === "bigint" ? String(v) : v))).not.toContain(TOKEN);
    const s = await call(await login(PHONES.owner), "GET", "/settings");
    expect(JSON.stringify(s.data)).not.toMatch(/tokenLocked|5551/);

    fake.telegram.length = 0;
    expect((await call(sa, "POST", "/watchdog/test-alert")).status).toBe(200);
    expect(fake.telegram.map((t) => t.chat)).toEqual(["5551", "-100777"]);
    expect(fake.lastBot).toBe(TOKEN);
  });

  it("an empty token keeps the saved one", async () => {
    const sa = await login(PHONES.superAdmin);
    const r = await call(sa, "PUT", "/settings/telegram", { token: "", chats: ["5551", "5552"], backupChat: "5552" });
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ chats: ["5551", "5552"], backupChat: "5552" });
    fake.telegram.length = 0;
    await call(sa, "POST", "/watchdog/test-alert");
    expect(fake.lastBot).toBe(TOKEN);
    expect(fake.telegram).toHaveLength(2);
  });

  it("no internet: a token that looks right is saved anyway", async () => {
    const sa = await login(PHONES.superAdmin);
    fake.mode = "down";
    expect((await call(sa, "PUT", "/settings/telegram", good)).status).toBe(200);
    fake.mode = "ok";
  });

  it("remove: the .env bot is used again", async () => {
    const sa = await login(PHONES.superAdmin);
    const r = await call(sa, "DELETE", "/settings/telegram");
    expect(r.data).toMatchObject({ source: "env", chats: ["111", "222"] });
    expect(await testDb.setting.findUnique({ where: { key: "telegram" } })).toBeNull();
    fake.telegram.length = 0;
    await call(sa, "POST", "/watchdog/test-alert");
    expect(fake.lastBot).toBe("test-bot");
  });
});
