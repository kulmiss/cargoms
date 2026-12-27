import { usablePermissions } from "./permissions";
import { cookies, headers } from "next/headers";
import { createHash, randomBytes } from "crypto";
import { hash as makeHash, verify } from "@node-rs/bcrypt";
import { db } from "./db";
import { getSettings } from "./settings";

export const SESSION_COOKIE = "cms_session";

/** A login ends after 30 days, also when it is used every day (the login cookie lives as long). */
export const SESSION_DAYS = 30;

export type CurrentUser = {
  id: string;
  name: string;
  phone: string;
  roleId: string;
  roleName: string;
  roleKey: string | null;
  isSuperAdmin: boolean;
  allBranches: boolean;
  permissions: string[];
  branchId: string | null;
  branchName: string | null;
  cityId: string | null;
  countryId: string | null;
  timeZone: string;
  currencies: string[];
  prefs: Record<string, unknown>;
  sessionId: string;
  /** Logged in with the driver app (not the website). */
  app: boolean;
};

export function hashToken(t: string) {
  return createHash("sha256").update(t).digest("hex");
}

// Speed: checking a password is slow on purpose (so nobody can guess fast). This library does it next to the app.
// The one before (bcryptjs) did it inside the app: with 20 logins at once, everybody waited more than 1 second.
// Passwords saved before still work.
export async function hashPassword(p: string) {
  return makeHash(p, { cost: 10 });
}

export async function checkPassword(p: string, hash: string) {
  return verify(p, hash);
}

export function newToken() {
  return randomBytes(32).toString("base64url");
}

export async function createSession(userId: string, ua = "", ip = "", app = false) {
  const token = newToken();
  await db.session.create({ data: { userId, tokenHash: hashToken(token), userAgent: ua.slice(0, 200), ip, app } });
  return token;
}

// Short copy of sessions so each click does not hit the database.
// It is kept on globalThis: pages and API parts of the app load their own copy of this file,
// and each copy must see the same list. Otherwise a turned-off worker or a changed role still worked on pages for 4 seconds.
const g = globalThis as unknown as { __cargomsSessions?: Map<string, { at: number; user: CurrentUser }> };
const sessionCache = (g.__cargomsSessions ??= new Map<string, { at: number; user: CurrentUser }>());
const CACHE_MS = 4000;

export function forgetSessions(userId?: string) {
  if (!userId) return sessionCache.clear();
  for (const [k, v] of sessionCache) if (v.user.id === userId) sessionCache.delete(k);
}

/**
 * Saves small personal choices next to the ones that are there. The database puts them together, so two saves at the
 * same moment (two lists, or a list and a new shipment) both stay. Before, the second one wiped the first.
 */
export async function savePrefs(userId: string, patch: Record<string, unknown>) {
  const [row] = await db.$queryRaw<{ prefs: Record<string, unknown> }[]>`
    UPDATE "User" SET prefs = prefs || ${JSON.stringify(patch)}::jsonb WHERE id = ${userId} RETURNING prefs`;
  forgetSessions(userId);
  return row?.prefs ?? {};
}

async function readToken(): Promise<string | null> {
  const h = await headers();
  const auth = h.get("authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  const c = await cookies();
  return c.get(SESSION_COOKIE)?.value ?? null;
}

export async function getUserByToken(token: string): Promise<CurrentUser | null> {
  const th = hashToken(token);
  const hit = sessionCache.get(th);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.user;

  const s = await db.session.findUnique({
    where: { tokenHash: th },
    include: { user: { include: { role: true, branch: { include: { city: { include: { country: true } } } } } } },
  });
  if (!s || !s.user.active) return null;
  // Before, only the cookie ended. A copied login (or one in an app) worked for ever.
  if (Date.now() - s.createdAt.getTime() > SESSION_DAYS * 864e5) {
    await db.session.delete({ where: { id: s.id } }).catch(() => {});
    return null;
  }
  const settings = await getSettings();
  // The driver app has no auto logout: it asks for its PIN, and scans made without internet must still be sent hours
  // later. Not for strong accounts (roles that see all branches).
  const noIdle = s.app && !s.user.role.allBranches && !s.user.role.isSuperAdmin;
  const idleMs = settings.idleLogoutMinutes * 60_000;
  if (!noIdle && idleMs > 0 && Date.now() - s.lastSeenAt.getTime() > idleMs) {
    await db.session.delete({ where: { id: s.id } }).catch(() => {});
    return null;
  }
  // A check from a hidden browser tab is not the worker doing something (see backgroundFetcher).
  const background = (await headers()).get("x-background") === "1";
  if (!background && Date.now() - s.lastSeenAt.getTime() > 30_000) {
    await db.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
  }
  const u = s.user;
  const country = u.branch?.city.country;
  const user: CurrentUser = {
    id: u.id,
    name: u.name,
    phone: u.phone,
    roleId: u.roleId,
    roleName: u.role.name,
    roleKey: u.role.key,
    isSuperAdmin: u.role.isSuperAdmin,
    allBranches: u.role.allBranches || u.role.isSuperAdmin,
    permissions: usablePermissions(u.role),
    branchId: u.branchId,
    branchName: u.branch?.name ?? null,
    cityId: u.branch?.cityId ?? null,
    countryId: country?.id ?? null,
    timeZone: country?.timeZone ?? "Africa/Addis_Ababa",
    currencies: country?.currencies ?? [],
    prefs: (u.prefs as Record<string, unknown>) ?? {},
    sessionId: s.id,
    app: s.app,
  };
  // Take out the copies that are too old to use. Before, each login stayed in the memory until a restart.
  if (sessionCache.size >= 200)
    for (const [k, v] of sessionCache) if (Date.now() - v.at >= CACHE_MS) sessionCache.delete(k);
  sessionCache.set(th, { at: Date.now(), user });
  return user;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const token = await readToken();
  if (!token) return null;
  return getUserByToken(token);
}

export function can(user: CurrentUser | null, perm: string) {
  if (!user) return false;
  return user.isSuperAdmin || user.permissions.includes(perm);
}

/** Limit a database search to the branches this person may see. */
export function branchScope(user: CurrentUser, field = "branchId"): Record<string, unknown> {
  if (user.allBranches) return {};
  return { [field]: user.branchId ?? "__none__" };
}

export function canSeeBranch(user: CurrentUser, branchId: string | null | undefined) {
  return user.allBranches || (!!branchId && branchId === user.branchId);
}
