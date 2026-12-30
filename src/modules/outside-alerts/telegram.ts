// Sends alerts to the owner's phone with Telegram (a free chat app).
// The bot token and the chat numbers come from Settings > Telegram, or from the .env file (see telegram-config.ts).
// TELEGRAM_API_URL is only for tests (a fake Telegram). Leave it empty in real use.
import { getTelegramConfig, groupMoved } from "./telegram-config";

const NOT_SET_UP = "Telegram is not set up yet. The super admin can do it in Settings > Telegram.";

const apiBase = () => (process.env.TELEGRAM_API_URL || "https://api.telegram.org").replace(/\/$/, "");

export async function telegramReady() {
  const c = await getTelegramConfig();
  return !!(c.token && c.chats.length);
}

/** Sends one text to every chat. Never throws. `sent` = how many chats got it. */
export async function sendTelegram(text: string): Promise<{ ok: boolean; sent: number; error?: string }> {
  const { token, chats } = await getTelegramConfig();
  if (!token || !chats.length) return { ok: false, sent: 0, error: NOT_SET_UP };
  const base = apiBase();
  const errors: string[] = [];
  for (const chat of chats) {
    const send = (to: string | number) =>
      fetch(`${base}/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: to, text: text.slice(0, 4000), disable_web_page_preview: true }),
        signal: AbortSignal.timeout(10_000),
      });
    type Refused = { description?: string; parameters?: { migrate_to_chat_id?: number } };
    try {
      let res = await send(chat);
      let data: Refused = res.ok ? {} : await res.json().catch(() => ({}));
      // A small group became a big one (Telegram does this by itself, for example when it gets a new admin).
      // Then it has a new number, and Telegram tells it here. Before, this group got no alerts any more.
      const moved = data.parameters?.migrate_to_chat_id;
      if (moved) {
        res = await send(moved);
        data = res.ok ? {} : await res.json().catch(() => ({}));
        if (res.ok) await groupMoved(chat, String(moved));
      }
      if (!res.ok) errors.push(`${chat}: ${data.description ?? `error ${res.status}`}`);
    } catch (e) {
      errors.push(
        `${chat}: ${e instanceof Error && e.name === "TimeoutError" ? "Telegram did not answer" : "no internet connection to Telegram"}`,
      );
    }
  }
  if (errors.length) console.error("Telegram alert failed:", errors.join("; "));
  const sent = chats.length - errors.length;
  return errors.length ? { ok: false, sent, error: errors.join("; ") } : { ok: true, sent };
}

/** A Telegram bot can send a file of 50 MB at most (core.telegram.org/bots/faq). We stay a little under it. */
export const TELEGRAM_FILE_LIMIT = 49 * 1024 * 1024;

/**
 * The one chat that gets the backup file: the one that was picked, or the first PERSON in the list.
 * Never a group by itself (its number starts with a minus): a group can have people who should not get the file.
 */
export async function backupChat() {
  const c = await getTelegramConfig();
  return c.backupChat || c.chats.find((x) => !x.startsWith("-")) || "";
}

type Update = Record<
  string,
  { chat?: { id: number; type?: string; title?: string; first_name?: string; last_name?: string; username?: string } }
>;
export type FoundChat = { id: string; name: string; group: boolean };

/** Asks Telegram something with GET. Never throws, and never puts the token in an error text. */
async function ask(
  token: string,
  method: string,
): Promise<{ ok: true; result: unknown } | { ok: false; status: number }> {
  try {
    const res = await fetch(`${apiBase()}/bot${token}/${method}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, result: ((await res.json()) as { result?: unknown }).result };
  } catch {
    return { ok: false, status: 0 };
  }
}

/** Does Telegram know this token? "unknown" = Telegram could not be reached, so we cannot say. */
export async function checkToken(token: string): Promise<"ok" | "wrong" | "unknown"> {
  const r = await ask(token, "getMe");
  if (r.ok) return "ok";
  return r.status === 401 || r.status === 404 ? "wrong" : "unknown";
}

/**
 * Who wrote to the bot in the last 24 hours (Telegram keeps it no longer)? So nobody has to look for a chat number.
 * The messages themselves are not read or kept, only who sent them.
 */
export async function findChats(
  token: string,
): Promise<{ ok: true; chats: FoundChat[] } | { ok: false; error: string }> {
  // Telegram gives 100 at most, the OLDEST first. -100 = the newest 100. Before, in a busy group a new person was not found.
  const r = await ask(token, "getUpdates?offset=-100");
  if (!r.ok)
    return {
      ok: false,
      error:
        r.status === 401 || r.status === 404
          ? "Telegram does not know this bot token. Please copy it again from @BotFather."
          : r.status === 409
            ? "Another program uses this bot. Please make a new bot only for this system."
            : "Telegram cannot be reached now. Please check the internet and try again.",
    };
  const found = new Map<string, FoundChat>();
  for (const u of (Array.isArray(r.result) ? r.result : []) as Update[])
    for (const part of Object.values(u)) {
      const c = part && typeof part === "object" ? part.chat : undefined;
      if (!c?.id || c.type === "channel") continue;
      const person = [c.first_name, c.last_name].filter(Boolean).join(" ");
      const id = String(c.id);
      found.set(id, { id, name: (c.title || person || c.username || id).slice(0, 80), group: id.startsWith("-") });
    }
  return { ok: true, chats: [...found.values()].slice(-20) };
}

/** Sends one file to ONE chat. Never throws. */
export async function sendTelegramFile(
  path: string,
  name: string,
  caption: string,
): Promise<{ ok: boolean; error?: string }> {
  const { token } = await getTelegramConfig();
  const chat = await backupChat();
  if (!token || !chat) return { ok: false, error: NOT_SET_UP };
  const base = apiBase();
  try {
    const { openAsBlob } = await import("fs");
    const form = new FormData();
    form.append("chat_id", chat);
    form.append("caption", caption.slice(0, 1000));
    form.append("document", await openAsBlob(path), name);
    // A big file on a slow line needs time.
    const res = await fetch(`${base}/bot${token}/sendDocument`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(10 * 60_000),
    });
    if (res.ok) return { ok: true };
    const data = (await res.json().catch(() => ({}))) as { description?: string };
    return { ok: false, error: data.description ?? `error ${res.status}` };
  } catch (e) {
    const error =
      e instanceof Error && e.name === "TimeoutError"
        ? "Telegram did not answer"
        : "no internet connection to Telegram";
    console.error("Telegram file failed:", error);
    return { ok: false, error };
  }
}
