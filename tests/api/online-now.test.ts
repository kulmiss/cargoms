// "Online now": the super admin and the owner see which workers are logged in right now,
// and can log a worker out of one device. Weaker accounts cannot log out stronger ones.
import { describe, it, expect, beforeAll } from "vitest";
import { call, login, PHONES, branch, randomPhone } from "./helpers";
import { testDb } from "./db";
import type { ReportRow, Role, Session, User } from "./types";

const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-A146P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
let ipN = Math.floor(Math.random() * 50_000);
const ip = () => `10.77.${Math.floor(++ipN / 250)}.${ipN % 250}`;

let counterRoleId: string;
let strongRoleId: string;

/** Make a worker and log them in from a device. Returns the worker id and the login token. */
async function newWorker(roleId = counterRoleId) {
  const o = await login(PHONES.superAdmin);
  const phone = "+2519" + randomPhone("").slice(0, 8);
  const u = await call(o, "POST", "/users", {
    name: `Online Test ${phone.slice(-4)}`,
    phone,
    password: "right-pass",
    roleId,
    branchId: (await branch("Bole")).id,
  });
  if (u.status !== 200) throw new Error(JSON.stringify(u.data));
  return { id: u.data.user.id as string, name: u.data.user.name as string, phone };
}
async function deviceLogin(phone: string, ua = ANDROID) {
  const r = await call(
    null,
    "POST",
    "/auth/login",
    { phone, password: "right-pass" },
    { "user-agent": ua, "x-forwarded-for": ip() },
  );
  if (r.status !== 200 || !r.data.token) throw new Error(JSON.stringify(r.data));
  return r.data.token as string;
}
const online = async (token: string) => call(token, "GET", "/sessions/online");

beforeAll(async () => {
  const sa = await login(PHONES.superAdmin);
  const roles = (await call(sa, "GET", "/roles")).data.roles;
  counterRoleId = roles.find((r: Role) => r.key === "counter_worker").id;
  // A branch role that can do something the owner cannot (Feature Switches): stronger than the owner.
  // (The Roles page does not allow this mix, so it is put straight into the test database.)
  strongRoleId = (
    await testDb.role.create({
      data: {
        name: `Stronger ${Date.now()}`,
        description: "test",
        permissions: ["users.view", "features.manage"],
        allBranches: false,
      },
    })
  ).id;
});

describe("Online now list", () => {
  it("the owner sees a worker who just logged in, with an easy device name", async () => {
    const w = await newWorker();
    await deviceLogin(w.phone, ANDROID);
    const r = await online(await login(PHONES.owner));
    expect(r.status).toBe(200);
    const row = r.data.sessions.find((s: Session) => s.user.id === w.id);
    expect(row).toMatchObject({
      online: true,
      device: "Chrome on Android",
      phone: true,
      canLogOut: true,
      me: false,
      user: { name: w.name, role: "Counter worker", branch: expect.stringContaining("Bole") },
    });
    // The secret token is never sent.
    expect(JSON.stringify(row)).not.toMatch(/token/i);
  });

  it("the owner never sees the super admin; the super admin sees the owner", async () => {
    await login(PHONES.superAdmin);
    const ownerToken = await login(PHONES.owner);
    const own = await online(ownerToken);
    expect(own.data.sessions.some((s: Session) => s.user.phone === PHONES.superAdmin)).toBe(false);
    expect(own.data.sessions.find((s: Session) => s.me)).toBeTruthy();
    const sa = await online(await login(PHONES.superAdmin));
    expect(sa.data.sessions.some((s: Session) => s.user.phone === PHONES.owner)).toBe(true);
    expect(sa.data.sessions.some((s: Session) => s.user.phone === PHONES.superAdmin && s.me)).toBe(true);
  });

  it("branch managers, counter workers and drivers cannot open it", async () => {
    for (const p of [PHONES.boleManager, PHONES.boleCounter, PHONES.boleDriver]) {
      expect((await online(await login(p))).status).toBe(403);
    }
  });

  it("a worker who did nothing for 10 minutes is 'Logged in', not 'Online now'", async () => {
    const w = await newWorker();
    await deviceLogin(w.phone);
    await testDb.session.updateMany({
      where: { userId: w.id },
      data: { lastSeenAt: new Date(Date.now() - 10 * 60_000) },
    });
    const row = (await online(await login(PHONES.owner))).data.sessions.find((s: Session) => s.user.id === w.id);
    expect(row.online).toBe(false);
  });

  it("a login older than the auto logout time is not shown (it is already closed)", async () => {
    const w = await newWorker();
    await deviceLogin(w.phone);
    await testDb.session.updateMany({
      where: { userId: w.id },
      data: { lastSeenAt: new Date(Date.now() - 3 * 24 * 3600_000) },
    });
    const rows = (await online(await login(PHONES.owner))).data.sessions.filter((s: Session) => s.user.id === w.id);
    expect(rows).toHaveLength(0);
  });

  it("the Workers list shows a green dot only to people who may see Online now", async () => {
    const w = await newWorker();
    await deviceLogin(w.phone);
    const forOwner = (
      await call(await login(PHONES.owner), "GET", `/users?q=${encodeURIComponent(w.name)}`)
    ).data.users.find((u: User) => u.id === w.id);
    expect(forOwner.online).toBe(true);
    const forManager = (
      await call(await login(PHONES.boleManager), "GET", `/users?q=${encodeURIComponent(w.name)}`)
    ).data.users.find((u: User) => u.id === w.id);
    expect(forManager.online).toBeUndefined();
  });
});

describe("Log out one device", () => {
  it("the owner logs a worker out of one device; the other device stays logged in", async () => {
    const w = await newWorker();
    const phoneToken = await deviceLogin(w.phone, ANDROID);
    const pcToken = await deviceLogin(w.phone, WINDOWS);
    const o = await login(PHONES.owner);
    const rows = (await online(o)).data.sessions.filter((s: Session) => s.user.id === w.id);
    expect(rows.map((s: ReportRow) => s.device).sort()).toEqual(["Chrome on Android", "Edge on Windows"]);
    const phoneRow = rows.find((s: ReportRow) => s.device === "Chrome on Android");
    expect((await call(o, "DELETE", `/sessions/${phoneRow.id}`)).status).toBe(200);
    expect((await call(phoneToken, "GET", "/auth/me")).status).toBe(401);
    expect((await call(pcToken, "GET", "/auth/me")).status).toBe(200);
    // It is written in the Activity Log.
    const log = await testDb.activityLog.findFirst({ where: { action: "user.logout_device", entityId: w.id } });
    expect(log?.summary).toContain("Chrome on Android");
  });

  it("the owner cannot log out a stronger account (button hidden, and the server says no)", async () => {
    const w = await newWorker(strongRoleId);
    const t = await deviceLogin(w.phone);
    const o = await login(PHONES.owner);
    const row = (await online(o)).data.sessions.find((s: Session) => s.user.id === w.id);
    expect(row.canLogOut).toBe(false);
    expect((await call(o, "DELETE", `/sessions/${row.id}`)).status).toBe(403);
    expect((await call(t, "GET", "/auth/me")).status).toBe(200);
    // The super admin can.
    const sa = await login(PHONES.superAdmin);
    const saRow = (await online(sa)).data.sessions.find((s: Session) => s.user.id === w.id);
    expect(saRow.canLogOut).toBe(true);
    expect((await call(sa, "DELETE", `/sessions/${saRow.id}`)).status).toBe(200);
    expect((await call(t, "GET", "/auth/me")).status).toBe(401);
  });

  it("the owner cannot log out the super admin (not even by guessing the id)", async () => {
    const sa = await login(PHONES.superAdmin);
    const me = (await online(sa)).data.sessions.find((s: Session) => s.me);
    const r = await call(await login(PHONES.owner), "DELETE", `/sessions/${me.id}`);
    expect(r.status).toBe(404);
    expect((await call(sa, "GET", "/auth/me")).status).toBe(200);
  });

  it("you cannot log out your own device from this page", async () => {
    const o = await login(PHONES.owner);
    const me = (await online(o)).data.sessions.find((s: Session) => s.me);
    expect(me.canLogOut).toBe(false);
    expect((await call(o, "DELETE", `/sessions/${me.id}`)).status).toBe(400);
  });

  it("a branch manager cannot log anyone out of a device", async () => {
    const w = await newWorker();
    await deviceLogin(w.phone);
    const s = await testDb.session.findFirstOrThrow({ where: { userId: w.id } });
    expect((await call(await login(PHONES.boleManager), "DELETE", `/sessions/${s.id}`)).status).toBe(403);
  });
});
