import { z } from "zod";
import { cookies } from "next/headers";
import { route, body, fail, clientIp } from "@/lib/api";
import { db } from "@/lib/db";
import { checkPassword, createSession, SESSION_COOKIE } from "@/lib/auth";
import { MAX_WRONG_PASSWORDS, LOCK_MINUTES, lockMinutesLeft, ipBlocked, addIpWrong } from "@/lib/login-guard";
import { logActivity } from "@/lib/activity";
import { findUserByPhone } from "@/modules/auth/service";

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
  if (!ok) {
    addIpWrong(ip);
    // Count in the database in one step, so fast tries at the same moment are all counted.
    const { failedLogins: tries } = await db.user.update({ where: { id: u.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } });
    const lock = tries >= MAX_WRONG_PASSWORDS;
    if (lock) await db.user.updateMany({ where: { id: u.id, lockedAt: null }, data: { lockedAt: new Date() } });
    await logActivity({ user: u, action: lock ? "login.locked" : "login.wrong_password", entity: "user", entityId: u.id, summary: lock ? `Account locked for ${LOCK_MINUTES} minutes after ${MAX_WRONG_PASSWORDS} wrong passwords` : `Wrong password (${tries} of ${MAX_WRONG_PASSWORDS})`, ip });
    if (lock) fail(423, `Too many wrong passwords. Your account is locked for ${LOCK_MINUTES} minutes. Or ask your branch manager to unlock it.`);
    fail(401, `Wrong phone number or password. ${MAX_WRONG_PASSWORDS - tries} tries left.`);
  }
  await db.user.update({ where: { id: u.id }, data: { failedLogins: 0, lastLoginAt: new Date() } });
  const token = await createSession(u.id, req.headers.get("user-agent") ?? "", ip);
  const secure = (process.env.APP_URL ?? "").startsWith("https://");
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * 30 });
  await logActivity({ user: u, action: "login", entity: "user", entityId: u.id, summary: "Logged in", ip });
  // The token is also returned for mobile apps (send it as "Authorization: Bearer <token>").
  return { ok: true, token };
});
