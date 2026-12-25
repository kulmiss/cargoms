import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { hashPassword, forgetSessions } from "@/lib/auth";
import { findUserByPhone, hashCode } from "@/modules/auth/service";
import { logActivity } from "@/lib/activity";
import { checkNewPassword } from "@/lib/password-rules";

const Schema = z.object({
  phone: z.string().min(4),
  code: z.string().min(6, "The code has 6 numbers."),
  password: z
    .string()
    .min(6, "The new password must have at least 6 letters or numbers.")
    .max(72, "The password is too long (72 letters max)."),
});

export const POST = route({ public: true }, async ({ req }) => {
  const { phone, code, password } = await body(req, Schema);
  // A code sent before the switch was turned off does not work any more.
  if (!(await isOn("reset_sms")))
    fail(400, "Password reset by SMS is turned off. Ask your manager to set a new password for you.");
  // One answer for every problem (unknown phone, no code, too many tries, wrong code),
  // so nobody can find out which phones have an account.
  const WRONG = "The code is wrong or too old. Check it, or ask for a new code.";
  const user = await findUserByPhone(phone);
  if (!user) fail(400, WRONG);
  const rc = await db.passwordResetCode.findFirst({
    where: { userId: user!.id, used: false, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!rc) fail(400, WRONG);
  // Count the guess FIRST, in one step. Many guesses at the same moment still get only 5 tries.
  const took = await db.passwordResetCode.updateMany({
    where: { id: rc!.id, used: false, tries: { lt: 5 } },
    data: { tries: { increment: 1 } },
  });
  if (!took.count) fail(400, WRONG);
  if (rc!.codeHash !== hashCode(code.trim())) fail(400, WRONG);
  checkNewPassword(password, user!.phone); // the code still works, so the worker can type another password
  await db.$transaction([
    db.passwordResetCode.update({ where: { id: rc!.id }, data: { used: true } }),
    db.user.update({
      where: { id: user!.id },
      data: { passwordHash: await hashPassword(password), failedLogins: 0, lockedAt: null },
    }),
    db.session.deleteMany({ where: { userId: user!.id } }),
    // A half-done login with the OLD password (waiting for the app code) stops too.
    db.loginTicket.deleteMany({ where: { userId: user!.id } }),
  ]);
  forgetSessions(user!.id);
  await logActivity({
    user: user!,
    action: "password.reset",
    entity: "user",
    entityId: user!.id,
    summary: "Set a new password with an SMS code",
  });
  return { ok: true };
});
