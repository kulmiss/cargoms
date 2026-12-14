import { z } from "zod";
import { route, body, fail, clientIp } from "@/lib/api";
import { db } from "@/lib/db";
import { checkPassword } from "@/lib/auth";
import { MAX_WRONG_PASSWORDS, LOCK_MINUTES, lockMinutesLeft, ipBlocked, addIpWrong } from "@/lib/login-guard";
import { findUserByPhone } from "@/modules/auth/service";
import { countWrong, finishLogin, needsTwoStep, startTicket } from "@/modules/auth/two-step";

const Schema = z.object({ phone: z.string().min(4, "Please type your phone number."), password: z.string().min(1, "Please type your password.") });

export const POST = route({ public: true }, async ({ req }) => {
  const { phone, password } = await body(req, Schema);
  const ip = clientIp(req);
  if (ipBlocked(ip)) fail(429, `Too many wrong passwords from this place. Please wait ${LOCK_MINUTES} minutes and try again.`);
  const user = await findUserByPhone(phone);
  if (!user) {
    addIpWrong(ip);
    fail(401, "Wrong phone number or password.");
  }
  const u = user!;
  if (!u.active) fail(403, "This account is turned off. Please talk to the owner.");
  const left = lockMinutesLeft(u.lockedAt);
  if (left > 0) fail(423, `This account is locked after ${MAX_WRONG_PASSWORDS} wrong passwords. Try again in ${left} minute${left === 1 ? "" : "s"}, or ask your branch manager to unlock it.`);
  // An old lock is over: start counting again.
  if (u.lockedAt) await db.user.update({ where: { id: u.id }, data: { lockedAt: null, failedLogins: 0 } });
  const ok = await checkPassword(password, u.passwordHash);
  if (!ok) await countWrong(u, ip, "password");
  // Owner and super admin: the password is only step 1. Step 2 is the authenticator code.
  if (needsTwoStep(u)) return { ok: true, step: u.totpOnAt ? "code" : "setup", ticket: await startTicket(u.id) };
  const token = await finishLogin(u, req, ip, "Logged in");
  // The token is also returned for mobile apps (send it as "Authorization: Bearer <token>").
  return { ok: true, token };
});
