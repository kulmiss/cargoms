// Part A.7: the lock after 5 wrong passwords.
// Rules we want:
//  - 5 wrong passwords lock the account for 1 hour only. Then it opens by itself.
//  - A manager or the owner can unlock it at once. A password reset also unlocks it.
//  - A whole branch is never blocked. One place (internet address) that types wrong passwords for
//    MORE than 10 different phone numbers in 15 minutes is guessing: then NEW people there wait 15 minutes.
//    Workers who logged in from that place in the last 30 days still get in.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { call, login, PHONES, branch, randomPhone } from "./helpers";
import { testDb } from "./db";
import type { Role } from "./types";

let roleId: string;
async function newWorker() {
  const o = await login(PHONES.owner);
  const phone = "+2519" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const bole = await branch("Bole");
  const u = await call(o, "POST", "/users", {
    name: "Lock Test",
    phone,
    password: "right-pass",
    roleId,
    branchId: bole.id,
  });
  if (u.status !== 200) throw new Error(JSON.stringify(u.data));
  return { id: u.data.user.id as string, phone };
}
// Start at a random address: the app remembers wrong tries per address for 15 minutes, also between test runs.
let ipN = Math.floor(Math.random() * 50_000);
const ip = () => ({ "x-forwarded-for": `10.9.${Math.floor(++ipN / 250)}.${ipN % 250}` }); // a new "internet address"
const tryLogin = (phone: string, password: string, from = ip()) =>
  call(null, "POST", "/auth/login", { phone, password }, from);

beforeAll(async () => {
  const roles = (await call(await login(PHONES.owner), "GET", "/roles")).data.roles;
  roleId = roles.find((r: Role) => r.key === "counter_worker").id;
});
afterAll(() => testDb.$disconnect());

describe("login lock", () => {
  it("5 wrong passwords lock the account, and the message says for how long", async () => {
    const w = await newWorker();
    for (let i = 0; i < 5; i++) await tryLogin(w.phone, "wrong");
    const r = await tryLogin(w.phone, "right-pass");
    expect(r.status).toBe(423);
    expect(r.data.error).toMatch(/1 hour/);
  });

  it("the lock ends by itself after 1 hour", async () => {
    const w = await newWorker();
    for (let i = 0; i < 5; i++) await tryLogin(w.phone, "wrong");
    await testDb.user.update({ where: { id: w.id }, data: { lockedAt: new Date(Date.now() - 61 * 60_000) } });
    const r = await tryLogin(w.phone, "right-pass");
    expect(r.status).toBe(200);
  });

  it("still locked after 50 minutes (owner's wish: the lock is 1 hour, not 15 minutes)", async () => {
    const w = await newWorker();
    for (let i = 0; i < 5; i++) await tryLogin(w.phone, "wrong");
    await testDb.user.update({ where: { id: w.id }, data: { lockedAt: new Date(Date.now() - 50 * 60_000) } });
    expect((await tryLogin(w.phone, "right-pass")).status).toBe(423);
  });

  it("the branch manager can unlock at once", async () => {
    const w = await newWorker();
    for (let i = 0; i < 5; i++) await tryLogin(w.phone, "wrong");
    const m = await login(PHONES.boleManager);
    expect((await call(m, "POST", `/users/${w.id}/unlock`)).status).toBe(200);
    expect((await tryLogin(w.phone, "right-pass")).status).toBe(200);
  });

  it("a manager of ANOTHER branch cannot unlock", async () => {
    const w = await newWorker();
    for (let i = 0; i < 5; i++) await tryLogin(w.phone, "wrong");
    const other = await login(PHONES.direManager);
    expect((await call(other, "POST", `/users/${w.id}/unlock`)).status).toBe(404);
  });

  // R25 (owner's wish): never block a whole branch. The place limit counts DIFFERENT phone numbers,
  // and workers who logged in from that place before can always still log in.
  it("R25-1 many wrong passwords from one branch do NOT block the other workers there", async () => {
    const branchPlace = ip();
    const a = await newWorker(),
      b = await newWorker(),
      c = await newWorker();
    for (const w of [a, b]) for (let i = 0; i < 5; i++) await tryLogin(w.phone, "wrong", branchPlace); // 10 wrong, 2 workers
    expect((await tryLogin(c.phone, "right-pass", branchPlace)).status).toBe(200); // a new worker at the same place
    expect((await tryLogin(PHONES.boleCounter, "demo1234", branchPlace)).status).toBe(200);
    // Only the 2 workers who typed wrong 5 times wait (account lock).
    expect((await tryLogin(a.phone, "right-pass", branchPlace)).status).toBe(423);
  });

  it("R25-2 one place trying MORE than 10 different phones must wait (guessing), but only new people", async () => {
    const attacker = ip();
    const known = await newWorker();
    expect((await tryLogin(known.phone, "right-pass", attacker)).status).toBe(200); // logged in here before
    const victim = await newWorker();
    for (let i = 0; i < 11; i++) await tryLogin(randomPhone(), "x", attacker); // 11 different phones
    expect((await tryLogin(victim.phone, "right-pass", attacker)).status).toBe(429);
    expect((await tryLogin(known.phone, "right-pass", attacker)).status).toBe(200); // known here: still gets in
    expect((await tryLogin(victim.phone, "right-pass")).status).toBe(200); // other places are fine
  });

  it("R25-3 the 10th different phone is still fine (the limit is MORE than 10)", async () => {
    const place = ip();
    for (let i = 0; i < 10; i++) await tryLogin(randomPhone(), "x", place);
    const w = await newWorker();
    expect((await tryLogin(w.phone, "right-pass", place)).status).toBe(200);
  });

  it("right password resets the wrong-password count", async () => {
    const w = await newWorker();
    const from = ip();
    for (let i = 0; i < 4; i++) await tryLogin(w.phone, "wrong", from);
    expect((await tryLogin(w.phone, "right-pass", from)).status).toBe(200);
    for (let i = 0; i < 4; i++) await tryLogin(w.phone, "wrong", ip());
    expect((await tryLogin(w.phone, "right-pass")).status).toBe(200);
  });
});

describe("R26 the super admin sets the login safety numbers (Settings > Login safety)", () => {
  const defaults = { wrongPasswords: 5, lockMinutes: 60 };
  afterAll(async () => {
    await call(await login(PHONES.superAdmin), "PATCH", "/settings", { loginLimits: defaults });
  });

  it("starts at 5 wrong passwords and 1 hour", async () => {
    expect((await call(await login(PHONES.superAdmin), "GET", "/settings")).data.settings.loginLimits).toEqual(
      defaults,
    );
  });
  it("the owner cannot change them (only the super admin)", async () => {
    const r = await call(await login(PHONES.owner), "PATCH", "/settings", {
      loginLimits: { wrongPasswords: 20, lockMinutes: 5 },
    });
    expect(r.status).toBe(403);
    // Saving other settings with the same numbers still works for the owner.
    const s = (await call(await login(PHONES.owner), "GET", "/settings")).data.settings;
    expect(
      (
        await call(await login(PHONES.owner), "PATCH", "/settings", {
          loginLimits: s.loginLimits,
          maxWeightKg: s.maxWeightKg,
        })
      ).status,
    ).toBe(200);
  });
  it("numbers out of range are refused with a clear message", async () => {
    const sa = await login(PHONES.superAdmin);
    for (const bad of [
      { wrongPasswords: 2, lockMinutes: 60 },
      { wrongPasswords: 21, lockMinutes: 60 },
      { wrongPasswords: 5, lockMinutes: 4 },
      { wrongPasswords: 5, lockMinutes: 1441 },
      { wrongPasswords: 4.5, lockMinutes: 60 },
    ]) {
      const r = await call(sa, "PATCH", "/settings", { loginLimits: bad });
      expect(r.status, JSON.stringify(bad)).toBe(400);
    }
  });
  it("3 wrong passwords and 10 minutes: the lock follows the new numbers", async () => {
    const sa = await login(PHONES.superAdmin);
    expect((await call(sa, "PATCH", "/settings", { loginLimits: { wrongPasswords: 3, lockMinutes: 10 } })).status).toBe(
      200,
    );
    const w = await newWorker();
    for (let i = 0; i < 3; i++) await tryLogin(w.phone, "wrong");
    const r = await tryLogin(w.phone, "right-pass");
    expect(r.status).toBe(423);
    expect(r.data.error).toMatch(/3 wrong passwords/);
    expect(r.data.error).toMatch(/10 minutes/);
    await testDb.user.update({ where: { id: w.id }, data: { lockedAt: new Date(Date.now() - 11 * 60_000) } });
    expect((await tryLogin(w.phone, "right-pass")).status).toBe(200);
  });
});

describe("password reset code", () => {
  it("guessing the 6-number code many times at once is still limited to 5 guesses", async () => {
    const sa = await login(PHONES.superAdmin);
    await call(sa, "POST", "/features", { key: "reset_sms", enabled: true, confirm: true });
    const w = await newWorker();
    const f = await call(null, "POST", "/auth/forgot", { phone: w.phone }, ip());
    expect([200, 503]).toContain(f.status); // 503 = fake SMS not running in this file; the code is still made
    const guesses = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        call(null, "POST", "/auth/reset", { phone: w.phone, code: String(100000 + i), password: "newpass1" }, ip()),
      ),
    );
    // The answers all look the same now (to hide which phones have accounts), so count in the database.
    const rc = await testDb.passwordResetCode.findFirst({ where: { userId: w.id }, orderBy: { createdAt: "desc" } });
    expect(rc!.tries).toBeLessThanOrEqual(5);
    expect(guesses.filter((g) => g.status === 200)).toHaveLength(0);
  });
});
