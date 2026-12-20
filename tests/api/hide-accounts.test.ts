// The login and password-reset pages must NOT show if a phone number has an account.
// (Asked by the owner after security round 2.) An attacker should learn nothing from the answers.
import { describe, it, expect, beforeAll } from "vitest";
import { call, login, PHONES, branch } from "./helpers";
import type { Role } from "./types";

// Start at a random address: the app remembers wrong tries per address for 15 minutes, also between test runs.
let ipN = Math.floor(Math.random() * 50_000);
const ip = () => ({ "x-forwarded-for": `10.66.${Math.floor(++ipN / 250)}.${ipN % 250}` }); // new "internet address" each time
const unknownPhone = () => "+2519" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");

let roleId: string;
async function newWorker(active = true) {
  const o = await login(PHONES.owner);
  const phone = unknownPhone();
  const u = await call(o, "POST", "/users", {
    name: "Hide Test",
    phone,
    password: "right-pass",
    roleId,
    branchId: (await branch("Bole")).id,
  });
  if (u.status !== 200) throw new Error(JSON.stringify(u.data));
  if (!active) await call(o, "PATCH", `/users/${u.data.user.id}`, { active: false });
  return phone;
}
const loginTry = (phone: string, password = "wrong-pass") =>
  call(null, "POST", "/auth/login", { phone, password }, ip());

beforeAll(async () => {
  roleId = (await call(await login(PHONES.owner), "GET", "/roles")).data.roles.find(
    (r: Role) => r.key === "counter_worker",
  ).id;
  await call(await login(PHONES.superAdmin), "POST", "/features", { key: "reset_sms", enabled: true, confirm: true });
});

describe("login does not show if a phone has an account", () => {
  it("wrong password on a real account = same answer as an unknown phone", async () => {
    const real = await newWorker();
    for (let i = 0; i < 3; i++) {
      const a = await loginTry(real);
      const b = await loginTry(unknownPhone());
      expect(a.status).toBe(401);
      expect(a).toEqual(b);
    }
  });
  it("a turned-off account with a wrong password = same answer as an unknown phone", async () => {
    const off = await newWorker(false);
    expect(await loginTry(off)).toEqual(await loginTry(unknownPhone()));
  });
  it("a turned-off account with the RIGHT password still gets the clear 'turned off' message", async () => {
    const off = await newWorker(false);
    const r = await loginTry(off, "right-pass");
    expect(r.status).toBe(403);
    expect(r.data.error).toMatch(/turned off/);
  });
  it("the answer takes about the same time (time can't show it either)", async () => {
    const real = await newWorker();
    const median = async (phone: () => string) => {
      const ms: number[] = [];
      for (let i = 0; i < 7; i++) {
        const t = performance.now();
        await loginTry(phone());
        ms.push(performance.now() - t);
      }
      return ms.sort((x, y) => x - y)[3];
    };
    await loginTry(unknownPhone()); // warm up
    const realMs = await median(() => real);
    const unknownMs = await median(unknownPhone);
    expect(
      Math.abs(realMs - unknownMs),
      `real ${realMs.toFixed(0)} ms, unknown ${unknownMs.toFixed(0)} ms`,
    ).toBeLessThan(35);
  });
});

describe("password reset does not show if a phone has an account", () => {
  it("'send me a code' gives the same answer, also after many asks", async () => {
    const real = await newWorker();
    const other = unknownPhone();
    for (let i = 0; i < 5; i++) {
      const a = await call(null, "POST", "/auth/forgot", { phone: real }, ip());
      const b = await call(null, "POST", "/auth/forgot", { phone: other }, ip());
      expect(a.status, `ask ${i + 1}`).toBe(b.status);
      expect(a.data, `ask ${i + 1}`).toEqual(b.data);
    }
  });
  it("a wrong code gives the same answer for a real and an unknown phone", async () => {
    const real = await newWorker();
    await call(null, "POST", "/auth/forgot", { phone: real }, ip());
    const body = { code: "000000", password: "newpass1" };
    const a = await call(null, "POST", "/auth/reset", { ...body, phone: real }, ip());
    const b = await call(null, "POST", "/auth/reset", { ...body, phone: unknownPhone() }, ip());
    expect(a.status).toBe(400);
    expect(a).toEqual(b);
  });
});
