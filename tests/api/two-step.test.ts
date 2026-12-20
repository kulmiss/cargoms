// Security round 2, phase 3: two-step login for owner and super admin.
// Step 1: password. Step 2: the 6-digit code from an authenticator app (or a one-time backup code).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { call, login, loginWithCode, freshCode, PHONES, PASSWORD, TEST_TOTP_SECRET, branch } from "./helpers";
import { totpCode } from "../../src/lib/totp";
import { testDb } from "./db";
import type { Role } from "./types";

// Start at a random address: the app remembers wrong tries per address for 15 minutes, also between test runs.
let ipN = Math.floor(Math.random() * 50_000);
const ip = () => ({ "x-forwarded-for": `10.77.${Math.floor(++ipN / 250)}.${ipN % 250}` });
const passwordStep = (phone: string, password = PASSWORD) =>
  call(null, "POST", "/auth/login", { phone, password }, ip());
const codeStep = (ticket: string, code: string) => call(null, "POST", "/auth/login/code", { ticket, code }, ip());

let ownerRoleId: string;
/** A new user with the Owner role, made by the super admin. The app is not set up yet. */
async function newOwner() {
  const sa = await login(PHONES.superAdmin);
  const phone = "+2519" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const r = await call(sa, "POST", "/users", {
    name: "Second Owner",
    phone,
    password: "owner-pass-1",
    roleId: ownerRoleId,
    branchId: (await branch("Bole")).id,
  });
  if (r.status !== 200) throw new Error(JSON.stringify(r.data));
  return { id: r.data.user.id as string, phone, password: "owner-pass-1" };
}
/** Set up the app for a new owner. Returns the secret and the backup codes. */
async function setUp(o: { phone: string; password: string }) {
  const t = (await passwordStep(o.phone, o.password)).data.ticket;
  const s = await call(null, "POST", "/auth/2fa/setup", { ticket: t }, ip());
  const done = await call(
    null,
    "POST",
    "/auth/2fa/confirm",
    { ticket: t, code: await freshCode(o.phone, s.data.secret) },
    ip(),
  );
  return {
    secret: s.data.secret as string,
    backupCodes: done.data.backupCodes as string[],
    token: done.data.token as string,
  };
}

beforeAll(async () => {
  const roles = (await call(await login(PHONES.superAdmin), "GET", "/roles")).data.roles;
  ownerRoleId = roles.find((r: Role) => r.key === "owner").id;
});
afterAll(() => testDb.$disconnect());

describe("two-step login: who needs it", () => {
  it("owner: the right password alone does NOT log in; it asks for the code", async () => {
    const r = await passwordStep(PHONES.owner);
    expect(r.status).toBe(200);
    expect(r.data.token).toBeUndefined();
    expect(r.data.step).toBe("code");
    expect(typeof r.data.ticket).toBe("string");
  });
  it("super admin: also asks for the code", async () => {
    const r = await passwordStep(PHONES.superAdmin);
    expect(r.data.token).toBeUndefined();
    expect(r.data.step).toBe("code");
  });
  it("counter worker, manager and driver: password is enough (no change for them)", async () => {
    for (const p of [PHONES.boleCounter, PHONES.boleManager, PHONES.boleDriver]) {
      const r = await passwordStep(p);
      expect(r.status, p).toBe(200);
      expect(typeof r.data.token, p).toBe("string");
    }
  });
});

describe("two-step login: the code step", () => {
  it("right code logs in, and the token works", async () => {
    const r = await loginWithCode(PHONES.owner, PASSWORD, TEST_TOTP_SECRET, ip());
    expect(r.status).toBe(200);
    expect((await call(r.data.token, "GET", "/auth/me")).status).toBe(200);
  });
  it("wrong code is refused", async () => {
    const t = (await passwordStep(PHONES.superAdmin)).data.ticket;
    const wrong = totpCode(TEST_TOTP_SECRET) === "000000" ? "111111" : "000000";
    const r = await codeStep(t, wrong);
    expect(r.status).toBe(401);
    expect(r.data.error).toMatch(/code/i);
    // put the count back to 0 for the other tests
    await testDb.user.update({ where: { phone: PHONES.superAdmin }, data: { failedLogins: 0 } });
  });
  it("the same code cannot be used twice (someone who saw it can't reuse it)", async () => {
    const o = await newOwner();
    const { secret } = await setUp(o);
    const code = await freshCode(o.phone, secret);
    const first = await codeStep((await passwordStep(o.phone, o.password)).data.ticket, code);
    expect(first.status).toBe(200);
    const again = await codeStep((await passwordStep(o.phone, o.password)).data.ticket, code);
    expect(again.status).toBe(401);
  }, 120_000); // waits for up to three 30-second code windows
  it("the ticket is not a login: it can't open any page", async () => {
    const t = (await passwordStep(PHONES.owner)).data.ticket;
    expect((await call(t, "GET", "/auth/me")).status).toBe(401);
    expect((await call(t, "GET", "/shipments")).status).toBe(401);
  });
  it("a made-up or old ticket is refused", async () => {
    expect((await codeStep("made-up-ticket", "123456")).status).toBe(401);
    const t = (await passwordStep(PHONES.owner)).data.ticket;
    await testDb.loginTicket.updateMany({
      where: { user: { phone: PHONES.owner } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await codeStep(t, totpCode(TEST_TOTP_SECRET))).status).toBe(401);
  });
  it("5 wrong codes lock the account for 1 hour (codes can't be guessed)", async () => {
    const o = await newOwner();
    const { secret } = await setUp(o);
    for (let i = 0; i < 5; i++) await codeStep((await passwordStep(o.phone, o.password)).data.ticket, "000000");
    const r = await passwordStep(o.phone, o.password);
    expect(r.status).toBe(423);
    expect(r.data.error).toMatch(/1 hour/);
    void secret;
  });
  it("a backup code works once", async () => {
    const o = await newOwner();
    const { backupCodes } = await setUp(o);
    expect(backupCodes).toHaveLength(10);
    const ok = await codeStep((await passwordStep(o.phone, o.password)).data.ticket, backupCodes[0]);
    expect(ok.status).toBe(200);
    const again = await codeStep((await passwordStep(o.phone, o.password)).data.ticket, backupCodes[0]);
    expect(again.status).toBe(401);
  });
});

describe("two-step login: setting up the app", () => {
  it("a new owner must set up the app first; wrong code does not turn it on", async () => {
    const o = await newOwner();
    const r = await passwordStep(o.phone, o.password);
    expect(r.data.token).toBeUndefined();
    expect(r.data.step).toBe("setup");
    const s = await call(null, "POST", "/auth/2fa/setup", { ticket: r.data.ticket }, ip());
    expect(s.status).toBe(200);
    expect(s.data.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(s.data.qr).toMatch(/^data:image\/png;base64,/);
    expect(
      (await call(null, "POST", "/auth/2fa/confirm", { ticket: r.data.ticket, code: "000000" }, ip())).status,
    ).toBe(401);
    const ok = await call(
      null,
      "POST",
      "/auth/2fa/confirm",
      { ticket: r.data.ticket, code: await freshCode(o.phone, s.data.secret) },
      ip(),
    );
    expect(ok.status).toBe(200);
    expect(typeof ok.data.token).toBe("string");
    expect(ok.data.backupCodes).toHaveLength(10);
    // next time it asks for the code
    expect((await passwordStep(o.phone, o.password)).data.step).toBe("code");
  });
  it("someone who knows the password can't replace the app once it is set up", async () => {
    const t = (await passwordStep(PHONES.owner)).data.ticket;
    expect((await call(null, "POST", "/auth/2fa/setup", { ticket: t }, ip())).status).toBe(409);
    expect((await call(null, "POST", "/auth/2fa/confirm", { ticket: t, code: "123456" }, ip())).status).toBe(409);
  });
});

describe("two-step login: lost phone", () => {
  it("super admin can reset an owner's app; then the owner sets it up again", async () => {
    const o = await newOwner();
    await setUp(o);
    const sa = await login(PHONES.superAdmin);
    const r = await call(sa, "POST", `/users/${o.id}/2fa-reset`);
    expect(r.status).toBe(200);
    expect((await passwordStep(o.phone, o.password)).data.step).toBe("setup");
  });
  it("owner, manager and counter can NOT reset anyone's app", async () => {
    const o = await newOwner();
    for (const p of [PHONES.owner, PHONES.boleManager, PHONES.boleCounter]) {
      const r = await call(await login(p), "POST", `/users/${o.id}/2fa-reset`);
      expect([403, 404], p).toContain(r.status);
    }
  });
  it("the secret and backup codes are never sent in the workers list", async () => {
    const r = await call(await login(PHONES.superAdmin), "GET", "/users");
    const text = JSON.stringify(r.data);
    expect(text).not.toContain("totpSecret");
    expect(text).not.toContain("backupCodes");
    expect(text).not.toContain(TEST_TOTP_SECRET);
  });
});
