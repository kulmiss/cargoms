import { z } from "zod";
import { fail } from "@/lib/api";

// Shared by the two addresses of Settings > Telegram.

export function onlySuperAdmin(user: { isSuperAdmin: boolean }) {
  if (!user.isSuperAdmin) fail(403, "Only the super admin can see or change the Telegram bot.");
}

/** Empty = use the saved token. The strict form also keeps strange text out of the Telegram address. */
export const telegramToken = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || /^\d{5,20}:[A-Za-z0-9_-]{30,100}$/.test(v),
    "This is not a bot token. It looks like 7123456789:AAH... Copy all of it from @BotFather.",
  );
