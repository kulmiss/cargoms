import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { logActivity } from "@/lib/activity";
import { canLockSecrets } from "@/lib/secret-box";
import { checkToken } from "@/modules/outside-alerts/telegram";
import { getTelegramConfig, removeTelegramConfig, saveTelegramConfig } from "@/modules/outside-alerts/telegram-config";
import { onlySuperAdmin, telegramToken } from "@/modules/outside-alerts/telegram-rules";

// Settings > Telegram: the bot token and who gets the messages. Only the super admin can see or change it.

async function view() {
  const c = await getTelegramConfig();
  return {
    source: c.source,
    // The token itself is never sent to the browser. The screen only knows that one is saved.
    hasToken: !!c.token,
    chats: c.chats,
    backupChat: c.backupChat,
    tokenUnreadable: c.tokenUnreadable,
    canSave: canLockSecrets(),
    ready: !!(c.token && c.chats.length),
  };
}

export const GET = route({ perm: "settings.manage" }, async ({ user }) => {
  onlySuperAdmin(user);
  return view();
});

const Schema = z
  .object({
    token: telegramToken,
    chats: z
      .array(
        z
          .string()
          .trim()
          .regex(/^-?\d{3,20}$/, "A chat number has only digits, like 123456789. A group starts with a minus."),
      )
      .min(1, "Please add who gets the messages (one chat number or more).")
      .max(20, "20 people or groups at most.")
      .transform((l) => [...new Set(l)]),
    backupChat: z
      .string()
      .trim()
      .regex(/^\d{0,20}$/, "The backup file goes to one person, not to a group."),
  })
  .refine((v) => !v.backupChat || v.chats.includes(v.backupChat), {
    path: ["backupChat"],
    message: "The person who gets the backup file must be in the list.",
  });

export const PUT = route({ perm: "settings.manage" }, async ({ req, user }) => {
  onlySuperAdmin(user);
  const data = await body(req, Schema);
  if (!canLockSecrets())
    fail(
      400,
      "The server needs SETTINGS_KEY (16 letters or more) to keep the token safe. With Docker, update and start the system again: it makes the key by itself. Without Docker, add it to the .env file, start again, then save.",
    );
  const before = await getTelegramConfig();
  // No token typed: keep the one we have.
  const token = data.token || before.token;
  if (!token) fail(400, "Please type the bot token.");
  // A wrong token is found now, not on the day something breaks. No internet = we save it anyway.
  if (data.token && (await checkToken(data.token)) === "wrong")
    fail(400, "Telegram does not know this bot token. Please copy it again from @BotFather.");
  await saveTelegramConfig({ ...data, token });
  // Never write the token in the activity log. Only say if it changed.
  await logActivity({
    user,
    action: "settings.update",
    entity: "setting",
    entityId: "telegram",
    summary: `Changed the Telegram bot${token !== before.token ? " (new token)" : ""}. Messages go to ${data.chats.length} ${data.chats.length === 1 ? "chat" : "chats"}.`,
    before: { chats: before.chats, backupChat: before.backupChat },
    after: { chats: data.chats, backupChat: data.backupChat },
    branchId: null,
  });
  return view();
});

export const DELETE = route({ perm: "settings.manage" }, async ({ user }) => {
  onlySuperAdmin(user);
  const before = await getTelegramConfig();
  await removeTelegramConfig();
  await logActivity({
    user,
    action: "settings.update",
    entity: "setting",
    entityId: "telegram",
    summary: "Removed the Telegram bot from Settings.",
    before: { chats: before.chats, backupChat: before.backupChat },
    branchId: null,
  });
  return view();
});
