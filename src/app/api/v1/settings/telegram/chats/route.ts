import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { findChats } from "@/modules/outside-alerts/telegram";
import { getTelegramConfig } from "@/modules/outside-alerts/telegram-config";
import { onlySuperAdmin, telegramToken } from "@/modules/outside-alerts/telegram-rules";

// "Find my number" in Settings > Telegram: who wrote to the bot in the last 24 hours?
export const POST = route({ perm: "settings.manage" }, async ({ req, user }) => {
  onlySuperAdmin(user);
  const data = await body(req, z.object({ token: telegramToken }));
  const token = data.token || (await getTelegramConfig()).token;
  if (!token) fail(400, "Please type the bot token first.");
  const r = await findChats(token);
  if (!r.ok) return fail(502, r.error);
  return { chats: r.chats };
});
