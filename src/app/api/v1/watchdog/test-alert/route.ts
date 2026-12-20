import { route, fail } from "@/lib/api";
import { logActivity } from "@/lib/activity";
import { sendTestAlert } from "@/modules/outside-alerts/check";
import { telegramReady } from "@/modules/outside-alerts/telegram";

// "Send a test alert" on the Watchdog page: checks that Telegram alerts reach the owner's phone.
export const POST = route({ perm: "settings.manage" }, async ({ user }) => {
  if (!telegramReady())
    fail(
      400,
      "Telegram is not set up yet. Put TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in the .env file and start again. See docs/ALERTS.md.",
    );
  const r = await sendTestAlert();
  await logActivity({
    user,
    action: "alert.test",
    entity: "settings",
    summary: `Sent a test alert to Telegram: ${r.ok ? "OK" : "failed"}`,
    branchId: null,
  });
  if (!r.ok) fail(502, `Telegram did not take the message: ${r.error}`);
  return { ok: true };
});
