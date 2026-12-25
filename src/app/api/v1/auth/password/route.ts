import { z } from "zod";
import { route, body, fail, clientIp, ApiError } from "@/lib/api";
import { db } from "@/lib/db";
import { checkPassword, hashPassword, forgetSessions } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { countWrong, failIfLocked } from "@/modules/auth/two-step";
import { checkNewPassword } from "@/lib/password-rules";

const Schema = z.object({
  current: z.string().min(1, "Type your password now."),
  password: z
    .string()
    .min(6, "The new password must have at least 6 letters or numbers.")
    .max(72, "The password is too long (72 letters max)."),
});

export const POST = route({}, async ({ req, user }) => {
  const { current, password } = await body(req, Schema);
  const u = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  // Wrong tries count like at the login page. Before, someone at an open computer could try passwords here for ever.
  await failIfLocked(u.lockedAt);
  if (!(await checkPassword(current, u.passwordHash)))
    await countWrong(u, clientIp(req), "password").catch((e) => {
      // Not 401: the screen takes 401 as "logged out".
      if (e instanceof ApiError && e.status === 401) fail(400, "Your password now is wrong.");
      throw e;
    });
  checkNewPassword(password, u.phone);
  const passwordHash = await hashPassword(password);
  // Only while not locked: other guesses at this same moment may have locked the account.
  const { count } = await db.user.updateMany({
    where: { id: user.id, lockedAt: u.lockedAt },
    data: { passwordHash, failedLogins: 0, lockedAt: null },
  });
  if (!count) await failIfLocked(new Date());
  // A new password logs out all OTHER phones and computers (someone may know the old password). This one stays in.
  await db.session.deleteMany({ where: { userId: user.id, id: { not: user.sessionId } } });
  // A half-done login with the OLD password (waiting for the app code) stops too.
  await db.loginTicket.deleteMany({ where: { userId: user.id } });
  forgetSessions(user.id);
  await logActivity({
    user,
    action: "password.change",
    entity: "user",
    entityId: user.id,
    summary: "Changed own password",
  });
  return { ok: true };
});
