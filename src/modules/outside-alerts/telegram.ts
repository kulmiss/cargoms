// Sends alerts to the owner's phone with Telegram (a free chat app).
// Set in .env (see docs/ALERTS.md):
//   TELEGRAM_BOT_TOKEN = the key of your Telegram bot (from @BotFather)
//   TELEGRAM_CHAT_ID   = who gets the alerts. Several people: put commas, like "12345,67890"
// TELEGRAM_API_URL is only for tests (a fake Telegram). Leave it empty in real use.

export function telegramReady() {
  return !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

/** Sends one text to every chat. Never throws. `sent` = how many chats got it. */
export async function sendTelegram(text: string): Promise<{ ok: boolean; sent: number; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chats = (process.env.TELEGRAM_CHAT_ID ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  if (!token || !chats.length)
    return {
      ok: false,
      sent: 0,
      error: "Telegram is not set up. Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to the .env file.",
    };
  const base = (process.env.TELEGRAM_API_URL || "https://api.telegram.org").replace(/\/$/, "");
  const errors: string[] = [];
  for (const chat of chats) {
    try {
      const res = await fetch(`${base}/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000), disable_web_page_preview: true }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { description?: string };
        errors.push(`${chat}: ${data.description ?? `error ${res.status}`}`);
      }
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
