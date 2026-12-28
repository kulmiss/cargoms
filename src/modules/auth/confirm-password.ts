import { ApiError, clientIp, fail } from "@/lib/api";
import { checkPassword, type CurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { countWrong, failIfLocked } from "./two-step";

/**
 * "Type your password again", before something big. Someone at an open computer must not get through.
 * Wrong tries count like at the login page: else a person could try passwords here for ever.
 */
export async function confirmPassword(user: Pick<CurrentUser, "id">, password: string, req: Request) {
  const u = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  await failIfLocked(u.lockedAt);
  if (!(await checkPassword(password, u.passwordHash)))
    await countWrong(u, clientIp(req), "password").catch((e) => {
      // Not 401: the screen takes 401 as "logged out".
      if (e instanceof ApiError && e.status === 401) fail(400, "Your password is wrong.", "password");
      throw e;
    });
  // Only while not locked: other guesses at this same moment may have locked the account.
  const { count } = await db.user.updateMany({
    where: { id: u.id, lockedAt: u.lockedAt },
    data: { failedLogins: 0, lockedAt: null },
  });
  if (!count) await failIfLocked(new Date());
}
