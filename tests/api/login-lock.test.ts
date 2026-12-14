// Part A.7: the lock after 5 wrong passwords.
// Rules we want:
//  - 5 wrong passwords lock the account for 15 minutes only. Then it opens by itself.
//  - A manager or the owner can unlock it at once. A password reset also unlocks it.
//  - One attacker (one internet address) cannot lock many accounts: after 10 wrong tries
//    that address must wait 15 minutes.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { call, login, PHONES, branch, randomPhone } from "./helpers";
import { testDb } from "./db";

let roleId: string;
async function newWorker() {
  const o = await login(PHONES.owner);
  const phone = "+2519" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const bole = await branch("Bole");
  const u = await call(o, "POST", "/users", { name: "Lock Test", phone, password: "right-pass", roleId, branchId: bole.id });
  if (u.status !== 200) throw new Error(JSON.stringify(u.data));
  return { id: u.data.user.id as string, phone };
}
let ipN = 0;
const ip = () => ({ "x-forwarded-for": `10.9.${Math.floor(++ipN / 250)}.${ipN % 250}` }); // a new "internet address"
const tryLogin = (phone: string, password: string, from = ip()) => call(null, "POST", "/auth/login", { phone, password }, from);

beforeAll(async () => {
  const roles = (await call(await login(PHONES.owner), "GET", "/roles")).data.roles;
  roleId = roles.find((r: any) => r.key === "counter_worker").id;
});
afterAll(() => testDb.$disconnect());

describe("login lock", () => {
  it("5 wrong passwords lock the account, and the message says for how long", async () => {
    const w = await newWorker();
    for (let i = 0; i < 5; i++) await tryLogin(w.phone, "wrong");
    const r = await tryLogin(w.phone, "right-pass");
    expect(r.status).toBe(423);
    expect(r.data.error).toMatch(/15 minutes/);
  });

  it("the lock ends by itself after 15 minutes", async () => {
    const w = await newWorker();
    for (let i = 0; i < 5; i++) await tryLogin(w.phone, "wrong");
    await testDb.user.update({ where: { id: w.id }, data: { lockedAt: new Date(Date.now() - 16 * 60_000) } });
    const r = await tryLogin(w.phone, "right-pass");
    expect(r.status).toBe(200);
  });

  it("still locked after 10 minutes", async () => {
    const w = await newWorker();
    for (let i = 0; i < 5; i++) await tryLogin(w.phone, "wrong");
    await testDb.user.update({ where: { id: w.id }, data: { lockedAt: new Date(Date.now() - 10 * 60_000) } });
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

  it("one attacker address cannot lock many accounts: blocked after 10 wrong tries", async () => {
    const attacker = ip();
    const victims = [];
    for (let i = 0; i < 4; i++) victims.push(await newWorker());
    let blocked = 0;
    for (const v of victims) for (let i = 0; i < 5; i++) if ((await tryLogin(v.phone, "wrong", attacker)).status === 429) blocked++;
    expect(blocked).toBeGreaterThanOrEqual(10);
    // at least the last 2 workers were never locked and can log in from their own place
    for (const v of victims.slice(2)) expect((await tryLogin(v.phone, "right-pass")).status).toBe(200);
  });

  it("a wrong phone also counts for the attacker address", async () => {
    const attacker = ip();
    for (let i = 0; i < 10; i++) await tryLogin(randomPhone(), "x", attacker);
    expect((await tryLogin(PHONES.boleCounter, "demo1234", attacker)).status).toBe(429);
    expect((await tryLogin(PHONES.boleCounter, "demo1234")).status).toBe(200); // other places still fine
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

describe("password reset code", () => {
  it("guessing the 6-number code many times at once is still limited to 5 guesses", async () => {
    const sa = await login(PHONES.superAdmin);
    await call(sa, "POST", "/features", { key: "reset_sms", enabled: true, confirm: true });
    const w = await newWorker();
    const f = await call(null, "POST", "/auth/forgot", { phone: w.phone }, ip());
    expect([200, 503]).toContain(f.status); // 503 = fake SMS not running in this file; the code is still made
    const guesses = await Promise.all(Array.from({ length: 30 }, (_, i) => call(null, "POST", "/auth/reset", { phone: w.phone, code: String(100000 + i), password: "newpass1" }, ip())));
    // The answers all look the same now (to hide which phones have accounts), so count in the database.
    const rc = await testDb.passwordResetCode.findFirst({ where: { userId: w.id }, orderBy: { createdAt: "desc" } });
    expect(rc!.tries).toBeLessThanOrEqual(5);
    expect(guesses.filter((g) => g.status === 200)).toHaveLength(0);
  });
});
