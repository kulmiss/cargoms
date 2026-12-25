import { z } from "zod";
import { after } from "next/server";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { findUserByPhone, makeResetCode, hashCode } from "@/modules/auth/service";
import { sendNow } from "@/modules/messages/service";
import { logActivity } from "@/lib/activity";

const Schema = z.object({ phone: z.string().min(4, "Please type your phone number.") });

export const POST = route({ public: true }, async ({ req }) => {
  const { phone } = await body(req, Schema);
  const demo = process.env.DEMO_MODE === "true";
  // The switch counts on the demo website too (before, the demo ignored it, so the owner could not see it work).
  if (!(await isOn("reset_sms")))
    fail(400, "Password reset by SMS is turned off. Ask your manager to set a new password for you.");
  const user = await findUserByPhone(phone);
  // We do not say if the phone exists, to keep accounts safe.
  if (!user || !user.active) return { ok: true };
  const code = makeResetCode();
  const made = await db.$transaction(async (tx) => {
    // One ask at a time for each worker. Before, many asks at the same moment all passed the limit of 3: each one
    // sent an SMS (it costs money) and gave 5 more guesses.
    await tx.$executeRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
    const recent = await tx.passwordResetCode.count({
      where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 60 * 60_000) } },
    });
    if (recent >= 3) return false;
    await tx.passwordResetCode.create({
      data: { userId: user.id, codeHash: hashCode(code), expiresAt: new Date(Date.now() + 15 * 60_000) },
    });
    return true;
  });
  // Too many codes: send nothing, but give the same answer (so the answer can't show the phone has an account).
  if (!made) return { ok: true };
  const s = await getSettings();
  const text = s.messageTexts.resetCode.replace("{company}", s.branding.name).replace("{code}", code);
  // On the demo site there are no real messages, so we show the code.
  if (demo) {
    await logActivity({
      user,
      action: "password.reset_code",
      entity: "user",
      entityId: user.id,
      summary: "Asked for a password reset code",
    });
    return { ok: true, demoCode: code };
  }
  // The SMS is sent AFTER the answer. Before, the answer waited for the SMS, so it came later for a phone
  // that has an account than for one that has none: a stranger could measure the time and find the accounts.
  after(async () => {
    const sent = await sendNow({
      to: user.phone,
      body: text,
      kind: "RESET_CODE",
      smsOnly: true,
      branchId: user.branchId,
    });
    await logActivity({
      user,
      action: "password.reset_code",
      entity: "user",
      entityId: user.id,
      summary: "Asked for a password reset code",
    });
    if (!sent)
      await logActivity({
        user,
        action: "password.reset_code_failed",
        entity: "user",
        entityId: user.id,
        summary: "The reset code SMS could not be sent",
      });
  });
  return { ok: true };
});
