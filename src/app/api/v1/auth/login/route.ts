import { z } from "zod";
import { cookies } from "next/headers";
import { route, body, fail, clientIp } from "@/lib/api";
import { db } from "@/lib/db";
import { checkPassword, createSession, SESSION_COOKIE, MAX_WRONG_PASSWORDS } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { findUserByPhone } from "@/modules/auth/service";

const Schema = z.object({ phone: z.string().min(4, "Please type your phone number."), password: z.string().min(1, "Please type your password.") });

export const POST = route({ public: true }, async ({ req }) => {
  const { phone, password } = await body(req, Schema);
  const user = await findUserByPhone(phone);
  const ip = clientIp(req);
  if (!user) fail(401, "Wrong phone number or password.");
  const u = user!;
  if (!u.active) fail(403, "This account is turned off. Please talk to the owner.");
  if (u.lockedAt) fail(423, "This account is locked after 5 wrong passwords. Ask your branch manager to unlock it.");
  const ok = await checkPassword(password, u.passwordHash);
  if (!ok) {
    const tries = u.failedLogins + 1;
    const lock = tries >= MAX_WRONG_PASSWORDS;
    await db.user.update({ where: { id: u.id }, data: { failedLogins: tries, lockedAt: lock ? new Date() : null } });
    await logActivity({ user: u, action: lock ? "login.locked" : "login.wrong_password", entity: "user", entityId: u.id, summary: lock ? "Account locked after 5 wrong passwords" : `Wrong password (${tries} of ${MAX_WRONG_PASSWORDS})`, ip });
    if (lock) fail(423, "Too many wrong passwords. Your account is now locked. Ask your branch manager to unlock it.");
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
