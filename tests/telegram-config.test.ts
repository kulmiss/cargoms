// The Telegram bot from Settings must still work when the database is down (that is when the owner needs it most).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ db: { setting: { findUnique } } }));

import { lockSecret } from "../src/lib/secret-box";
import { backupChat } from "../src/modules/outside-alerts/telegram";
import { getTelegramConfig } from "../src/modules/outside-alerts/telegram-config";

const saved = (v: object) => findUnique.mockResolvedValue({ value: { tokenLocked: lockSecret("tok"), ...v } });

beforeEach(() => {
  vi.stubEnv("SETTINGS_KEY", "a-long-test-key-0123456789");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
  vi.stubEnv("TELEGRAM_CHAT_ID", "");
  (globalThis as { __cargomsTelegram?: unknown }).__cargomsTelegram = null;
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("Telegram bot from Settings", () => {
  it("database down for hours: the last known bot is still used", async () => {
    saved({ chats: ["5"] });
    expect(await getTelegramConfig()).toMatchObject({ source: "settings", token: "tok", chats: ["5"] });
    findUnique.mockRejectedValue(new Error("down"));
    vi.advanceTimersByTime(3 * 3600_000);
    expect(await getTelegramConfig()).toMatchObject({ token: "tok", chats: ["5"] });
  });

  it("SETTINGS_KEY was changed: it says so, and does not crash", async () => {
    saved({ chats: ["5"] });
    vi.stubEnv("SETTINGS_KEY", "another-long-test-key-98765");
    expect(await getTelegramConfig()).toMatchObject({ token: "", tokenUnreadable: true });
  });

  it("the backup file goes to the picked person, or the first person, never to a group by itself", async () => {
    saved({ chats: ["-100", "7", "8"], backupChat: "8" });
    expect(await backupChat()).toBe("8");
    (globalThis as { __cargomsTelegram?: unknown }).__cargomsTelegram = null;
    saved({ chats: ["-100", "7", "8"] });
    expect(await backupChat()).toBe("7");
    (globalThis as { __cargomsTelegram?: unknown }).__cargomsTelegram = null;
    saved({ chats: ["-100"] });
    expect(await backupChat()).toBe("");
  });
});
