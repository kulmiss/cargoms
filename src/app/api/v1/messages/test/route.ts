import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { cleanPhone } from "@/lib/phone";
import { trySend } from "@/modules/messages/service";
import { twilioReady } from "@/modules/messages/twilio";
import { getSettings } from "@/lib/settings";

// Send one test message to check that Twilio works.
export const POST = route({ perm: "settings.manage", feature: "messages" }, async ({ req, user }) => {
  const { to } = await body(
    req,
    z.object({
      to: z.string().trim().min(8, "Please type the phone number with the country code, like +251911223344."),
    }),
  );
  const phone = cleanPhone(to);
  if (!/^\+\d{8,15}$/.test(phone)) fail(400, "Type the full phone with country code, like +251911223344.");
  if (!(await twilioReady()))
    fail(
      400,
      "Twilio is not set up yet, or messages are turned off. The super admin can fix this in Settings > Messages (Twilio).",
    );
  const company = (await getSettings()).branding.name;
  const m = await db.messageLog.create({
    data: { to: phone, body: `${company} test message. If you see this, messages work.`, kind: "TEST" },
  });
  const ok = await trySend(m.id);
  const after = await db.messageLog.findUniqueOrThrow({ where: { id: m.id } });
  await logActivity({
    user,
    action: "message.test",
    entity: "message",
    entityId: m.id,
    summary: `Sent a test message to ${phone}: ${ok ? "OK" : "failed"}`,
    branchId: null,
  });
  return { ok, channel: after.channel, error: after.error };
});
