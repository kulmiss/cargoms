import { z } from "zod";
import { route, body, fail, clientIp } from "@/lib/api";
import { db } from "@/lib/db";
import { randomBytes } from "crypto";
import { checkPassword, hashPassword } from "@/lib/auth";
import { PLACE_MINUTES, lockMinutesLeft, ipBlocked, addIpWrong, timeText } from "@/lib/login-guard";
import { getSettings } from "@/lib/settings";
import { findUserByPhone } from "@/modules/auth/service";
import { countWrong, finishLogin, knownPlace, needsTwoStep, startTicket, WRONG_LOGIN } from "@/modules/auth/two-step";

// A real password hash of a random password nobody knows (made once). Checking against it
// takes the same time as checking a real password.
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hashPassword(randomBytes(16).toString("hex")));

const Schema = z.object({
  phone: z.string().min(4, "Please type your phone number."),
  password: z.string().min(1, "Please type your password."),
  app: z.literal("driver").optional(), // the login comes from the driver app
});

export const POST = route({ public: true }, async ({ req }) => {
  const { phone, password, app } = await body(req, Schema);
  const ip = clientIp(req);
  const user = await findUserByPhone(phone);
  // A place that is guessing many phone numbers: new people there wait. Workers who logged in here before still get in.
  if (ipBlocked(ip) && !(user && (await knownPlace(user.id, ip))))
    fail(429, `Too many wrong passwords from this place. Please wait ${PLACE_MINUTES} minutes and try again.`);
  // Unknown phone or turned-off account: same answer and same time as a wrong password,
  // so nobody can find out which phone numbers have an account.
  if (!user || !user.active) {
    const right = await checkPassword(password, user?.passwordHash ?? (await getDummyHash()));
    if (user && right) fail(403, "This account is turned off. Please talk to your manager.");
    addIpWrong(ip, phone);
    fail(401, WRONG_LOGIN);
  }
  const u = user!;
  const limits = (await getSettings()).loginLimits;
  const left = lockMinutesLeft(u.lockedAt, limits.lockMinutes);
  if (left > 0)
    fail(
      423,
      `This account is locked after ${limits.wrongPasswords} wrong passwords. Try again in ${timeText(left)}, or ask your branch manager to unlock it.`,
    );
  // An old lock is over: start counting again.
  // (Only this old lock: a new lock made at this same moment stays.)
  if (u.lockedAt)
    await db.user.updateMany({ where: { id: u.id, lockedAt: u.lockedAt }, data: { lockedAt: null, failedLogins: 0 } });
  const ok = await checkPassword(password, u.passwordHash);
  if (!ok) await countWrong(u, ip, "password");
  // Owner and super admin: the password is only step 1. Step 2 is the authenticator code.
  if (needsTwoStep(u)) return { ok: true, step: u.totpOnAt ? "code" : "setup", ticket: await startTicket(u.id) };
  const token = await finishLogin(u, req, ip, app ? "Logged in (driver app)" : "Logged in", !!app);
  // The token is also returned for mobile apps (send it as "Authorization: Bearer <token>").
  return { ok: true, token };
});
