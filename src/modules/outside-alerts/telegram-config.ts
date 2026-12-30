import { db } from "@/lib/db";
import { lockSecret, openSecret } from "@/lib/secret-box";

// Where the Telegram bot token and the chat numbers come from.
// 1. Settings > Telegram, typed by the super admin. Saved in the database. The token is locked (encrypted).
// 2. If nothing is saved there, the .env file (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_BACKUP_CHAT_ID).
// The token is NOT part of the normal settings list, so the owner never sees it.

export type TelegramConfig = {
  source: "settings" | "env" | "none";
  token: string;
  /** Everybody who gets the messages. A person is a number like 123456789, a group starts with a minus. */
  chats: string[];
  /** The one person who gets the backup file. Empty = the first person in the list. */
  backupChat: string;
  /** The saved token could not be opened (SETTINGS_KEY is missing or was changed). */
  tokenUnreadable: boolean;
};

/** What we keep in the database (Setting "telegram"). */
type Saved = { tokenLocked?: string; chats?: string[]; backupChat?: string };

const ROW_KEY = "telegram";
const store = globalThis as unknown as { __cargomsTelegram?: { at: number; value: TelegramConfig } | null };

function fromEnv(): TelegramConfig {
  const token = process.env.TELEGRAM_BOT_TOKEN ?? "";
  const chats = (process.env.TELEGRAM_CHAT_ID ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  return {
    source: token && chats.length ? "env" : "none",
    token,
    chats,
    backupChat: (process.env.TELEGRAM_BACKUP_CHAT_ID ?? "").trim(),
    tokenUnreadable: false,
  };
}

/**
 * Never throws. When the database does not answer, the last known values are used, whatever their age:
 * "The database is not answering" is the alert that matters most, and it must still reach the phone.
 */
export async function getTelegramConfig(): Promise<TelegramConfig> {
  const cache = store.__cargomsTelegram;
  if (cache && Date.now() - cache.at < 5000) return cache.value;
  let saved: Saved | null;
  try {
    const row = await db.setting.findUnique({ where: { key: ROW_KEY } });
    saved = (row?.value as Saved | null) ?? null;
  } catch {
    return cache?.value ?? fromEnv();
  }
  let value: TelegramConfig;
  if (saved?.tokenLocked) {
    const token = openSecret(saved.tokenLocked);
    value = {
      source: "settings",
      token: token ?? "",
      chats: saved.chats ?? [],
      backupChat: saved.backupChat ?? "",
      tokenUnreadable: token === null,
    };
  } else value = fromEnv();
  store.__cargomsTelegram = { at: Date.now(), value };
  return value;
}

/** Save what the super admin typed in Settings. */
export async function saveTelegramConfig(input: { token: string; chats: string[]; backupChat: string }) {
  const value: Saved = { tokenLocked: lockSecret(input.token), chats: input.chats, backupChat: input.backupChat };
  await db.setting.upsert({ where: { key: ROW_KEY }, create: { key: ROW_KEY, value }, update: { value } });
  // Read it again now, so the last known values (see above) are never the old ones.
  store.__cargomsTelegram = null;
  await getTelegramConfig();
}

/** Telegram gave a group a new number. Keep it. (In the .env file we cannot: there it is asked again each time.) */
export async function groupMoved(from: string, to: string) {
  try {
    const row = await db.setting.findUnique({ where: { key: ROW_KEY } });
    const saved = row?.value as Saved | undefined;
    if (!saved?.chats?.includes(from)) return;
    const chats = [...new Set(saved.chats.map((c) => (c === from ? to : c)))];
    await db.setting.update({ where: { key: ROW_KEY }, data: { value: { ...saved, chats } } });
    store.__cargomsTelegram = null;
  } catch (e) {
    console.error("The new number of a Telegram group could not be saved", e); // the message itself went out
  }
}

/** Forget what was typed in Settings. The .env file is used again (or nothing, when it is empty there too). */
export async function removeTelegramConfig() {
  await db.setting.deleteMany({ where: { key: ROW_KEY } });
  store.__cargomsTelegram = null;
  await getTelegramConfig();
}
