// Two-step login for owner and super admin: password first, then a 6-digit code
// from an authenticator app (or a one-time backup code).
import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import { createSession, hashToken, newToken, SESSION_COOKIE, SESSION_DAYS } from "@/lib/auth";
import { lockMinutesLeft, addIpWrong, KNOWN_PLACE_DAYS, timeText } from "@/lib/login-guard";
import { getSettings } from "@/lib/settings";
import { logActivity } from "@/lib/activity";
import { totpStepFor } from "@/lib/totp";
import { needsTwoStepRole, usablePermissions } from "@/lib/permissions";
import { checkDevice } from "@/modules/email/alerts";
import { DRIVER_APP_OFF, isOn } from "@/lib/features";
import type { Role, User } from "@prisma/client";

export type LoginUser = User & { role: Role };
const TICKET_MINUTES = 5;
/** Same words for "no such phone" and "wrong password", so nobody can find out which phones have an account. */
export const WRONG_LOGIN = "Wrong phone number or password.";
export const BACKUP_CODE_COUNT = 10;

/** Strong accounts need the code: super admin, owner and every role that sees all branches.
 *  Not on the demo website (everyone shares the demo accounts). */
export function needsTwoStep(u: LoginUser) {
  if (process.env.DEMO_MODE === "true") return false;
  return needsTwoStepRole(u.role);
}

/** The password was right: give a short ticket (5 minutes) for the code step. It is NOT a login. */
export async function startTicket(userId: string) {
  // Many guesses sent at the same moment: if the wrong ones locked the account meanwhile, the right one is refused too.
  const { lockedAt } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { lockedAt: true } });
  await failIfLocked(lockedAt);
  await db.loginTicket.deleteMany({ where: { OR: [{ userId }, { expiresAt: { lt: new Date() } }] } });
  const ticket = newToken();
  await db.loginTicket.create({
    data: {
      userId,
      tokenHash: hashToken("ticket:" + ticket),
      expiresAt: new Date(Date.now() + TICKET_MINUTES * 60_000),
    },
  });
  return ticket;
}

export async function readTicket(ticket: unknown) {
  const t =
    typeof ticket === "string" && ticket
      ? await db.loginTicket.findUnique({
          where: { tokenHash: hashToken("ticket:" + ticket) },
          include: { user: { include: { role: true } } },
        })
      : null;
  if (!t || t.expiresAt < new Date() || !t.user.active)
    fail(401, "This login took too long. Please type your password again.");
  await failIfLocked(t!.user.lockedAt);
  return t!;
}

/** Stops with "This account is locked" while the lock is on. */
export async function failIfLocked(lockedAt: Date | null) {
  const left = lockMinutesLeft(lockedAt, (await getSettings()).loginLimits.lockMinutes);
  if (left > 0) fail(423, `This account is locked. Try again in ${timeText(left)}.`);
}

/** Wrong password or wrong code: count it. 5 in a row lock the account for 1 hour (the super admin can change both numbers in Settings). */
export async function countWrong(
  u: Pick<LoginUser, "id" | "name" | "phone" | "branchId">,
  ip: string,
  what: "password" | "code",
) {
  addIpWrong(ip, u.phone);
  const { wrongPasswords: max, lockMinutes } = (await getSettings()).loginLimits;
  // Counted and locked in ONE step, so guesses at the same moment never see a full count without the lock.
  // A lock that is over does not count any more: start again from 1.
  const lockOver = new Date(Date.now() - lockMinutes * 60_000);
  const [{ tries }] = await db.$queryRaw<{ tries: number }[]>`
    UPDATE "User" SET
      "failedLogins" = CASE WHEN "lockedAt" <= ${lockOver} THEN 1 ELSE "failedLogins" + 1 END,
      "lockedAt" = CASE WHEN "lockedAt" <= ${lockOver} THEN NULL
        WHEN "lockedAt" IS NULL AND "failedLogins" + 1 >= ${max}::int THEN ${new Date()} ELSE "lockedAt" END
    WHERE id = ${u.id} RETURNING "failedLogins" AS tries`;
  const lock = tries >= max;
  await logActivity({
    user: u,
    action: lock ? "login.locked" : `login.wrong_${what}`,
    entity: "user",
    entityId: u.id,
    summary: lock
      ? `Account locked for ${timeText(lockMinutes)} after ${max} wrong tries`
      : `Wrong ${what} (${tries} of ${max})`,
    ip,
  });
  if (lock)
    fail(
      423,
      `Too many wrong ${what === "code" ? "codes" : "passwords"}. Your account is locked for ${timeText(lockMinutes)}. Or ask your branch manager to unlock it.`,
    );
  if (what === "code") fail(401, `Wrong code. ${max - tries} tries left.`);
  fail(401, WRONG_LOGIN);
}

/** Did this worker log in from this internet address in the last 30 days? Then a place limit never stops them. */
export async function knownPlace(userId: string, ip: string) {
  if (!ip) return false;
  const since = new Date(Date.now() - KNOWN_PLACE_DAYS * 864e5);
  return !!(await db.activityLog.findFirst({
    where: { action: "login", userId, ip, at: { gte: since } },
    select: { id: true },
  }));
}

/** All checks passed: make the session and the login cookie. */
export async function finishLogin(u: LoginUser, req: Request, ip: string, how: string, app = false) {
  if (app) await failIfNoDriverApp(u);
  // Checked again here, in one step with the save. Before, the lock was only checked at the start: many guesses sent
  // at the same moment all passed that check, so one could try hundreds of passwords at once instead of 5.
  const { lockMinutes } = (await getSettings()).loginLimits;
  const open = await db.user.updateMany({
    where: { id: u.id, OR: [{ lockedAt: null }, { lockedAt: { lte: new Date(Date.now() - lockMinutes * 60_000) } }] },
    data: { failedLogins: 0, lastLoginAt: new Date() },
  });
  if (!open.count) fail(423, `This account is locked. Try again in ${timeText(lockMinutes)}.`);
  const token = await createSession(u.id, req.headers.get("user-agent") ?? "", ip, app);
  // The app keeps the token itself. It needs no cookie.
  if (!app) await setCookie(token);
  await logActivity({ user: u, action: "login", entity: "user", entityId: u.id, summary: how, ip });
  await checkDevice(u, req, ip, app);
  return token;
}

async function setCookie(token: string) {
  const secure = (process.env.APP_URL ?? "").startsWith("https://");
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

/** The driver app is only for people who drive, and only while it is turned on. */
async function failIfNoDriverApp(u: LoginUser) {
  if (!(await isOn("driver_app"))) fail(403, DRIVER_APP_OFF);
  if (!u.role.isSuperAdmin && !usablePermissions(u.role).includes("trips.drive"))
    fail(403, "This app is only for drivers. Please use the website.");
}

/** Check a code from the app. A code can be used only once (saved in one step, so two fast tries can't both use it). */
export async function useAppCode(u: LoginUser, code: string) {
  if (!u.totpSecret) return false;
  const step = totpStepFor(u.totpSecret, code);
  if (step === null) return false;
  const r = await db.user.updateMany({ where: { id: u.id, totpLastStep: { lt: step } }, data: { totpLastStep: step } });
  return r.count === 1;
}

const cleanBackup = (code: string) =>
  String(code)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
const hashBackup = (code: string) => hashToken("backup:" + cleanBackup(code));

/** Check a backup code. Each one works only once. */
export async function useBackupCode(u: LoginUser, code: string) {
  const h = hashBackup(code);
  if (!cleanBackup(code) || !u.backupCodes.includes(h)) return false;
  // Only this code is taken out of the list of NOW. Before, the whole list was written back: two codes used at the
  // same moment gave each other back, so a used code worked again.
  const count = await db.$executeRaw`
    UPDATE "User" SET "backupCodes" = array_remove("backupCodes", ${h}) WHERE id = ${u.id} AND ${h} = ANY("backupCodes")`;
  return count === 1;
}

/** 10 new backup codes like "K7Q2-M9XD". Only their hashes are saved. */
export function newBackupCodes() {
  const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I: easy to read
  const codes = Array.from({ length: BACKUP_CODE_COUNT }, () => {
    const b = randomBytes(8);
    const s = Array.from(b, (x) => ABC[x % ABC.length]).join("");
    return `${s.slice(0, 4)}-${s.slice(4)}`;
  });
  return { codes, hashes: codes.map(hashBackup) };
}
