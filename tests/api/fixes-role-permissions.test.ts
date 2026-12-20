// Bug fixes from round 24: roles and permissions (all-branch rights, refunds, second login code, logging out old sessions).
// Each test failed BEFORE its fix. The code in each test name (like R23-1) is the bug-hunt round and bug number (evidence: bug-hunt/evidence/R24-*).
import { describe, it, expect, beforeAll } from "vitest";
import { call, login, PHONES, branch, mustSave, sendToAirport, loginWithCode, BASE, TEST_TOTP_SECRET } from "./helpers";
import { testDb } from "./db";
import type { Branch, Role } from "./types";

const newPhone = () => "+251911" + String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
// Start at a random address: the app remembers wrong tries per address for 15 minutes, also between test runs.
let ipN = Math.floor(Math.random() * 50_000);
const ip = () => ({ "x-forwarded-for": `10.24.${Math.floor(++ipN / 250)}.${ipN % 250}` });

async function role(maker: string, permissions: string[], allBranches = false) {
  return call(maker, "POST", "/roles", {
    name: `R24 ${Math.random().toString(36).slice(2, 10)}`,
    permissions,
    allBranches,
  });
}
async function worker(maker: string, roleId: string, br: string | null = "Bole") {
  const u = await call(maker, "POST", "/users", {
    name: "R24 Worker",
    phone: newPhone(),
    password: "pass12345",
    roleId,
    ...(br ? { branchId: (await branch(br)).id } : {}),
  });
  if (u.status !== 200) throw new Error(JSON.stringify(u.data));
  return u.data.user as { id: string; phone: string };
}

let owner: string, superAdmin: string;
beforeAll(async () => {
  owner = await login(PHONES.owner);
  superAdmin = await login(PHONES.superAdmin);
});

describe("R24-1 company-wide rights are only for roles that see all branches", () => {
  for (const p of ["branches.manage", "prices.manage", "settings.manage", "roles.manage", "requests.decide"]) {
    it(`a one-branch role cannot get "${p}"`, async () => {
      const r = await role(superAdmin, [p, "shipments.view"]);
      expect(r.status).toBe(400);
    });
  }
  it("adding it later to a one-branch role is refused too; on an all-branches role it is fine", async () => {
    const r = await role(owner, ["shipments.view"]);
    expect(
      (await call(owner, "PATCH", `/roles/${r.data.role.id}`, { permissions: ["shipments.view", "branches.manage"] }))
        .status,
    ).toBe(400);
    const all = await role(owner, ["shipments.view", "branches.manage"], true);
    expect(all.status).toBe(200);
    // Taking "Sees all branches" away from a role that has company rights is refused.
    expect((await call(owner, "PATCH", `/roles/${all.data.role.id}`, { allBranches: false })).status).toBe(400);
  });
  it("an old one-branch role that already has such a right (saved before this fix) cannot use it", async () => {
    const r = await role(owner, ["shipments.view"]);
    await testDb.role.update({
      where: { id: r.data.role.id },
      data: { permissions: ["shipments.view", "branches.manage", "requests.decide"] },
    });
    const w = await worker(owner, r.data.role.id);
    const t = await login(w.phone, "pass12345");
    const pb = await branch("Piassa");
    expect((await call(t, "PATCH", `/branches/${pb.id}`, { active: false })).status).toBe(403);
    expect((await call(owner, "GET", `/branches`)).data.branches.find((b: Branch) => b.id === pb.id).active).toBe(true);
  });
});

describe("R24-2 refunds: an answer only for requests the person can see", () => {
  it("a one-branch decider (old role) cannot answer another branch's request", async () => {
    const r = await role(owner, ["shipments.view"]);
    await testDb.role.update({
      where: { id: r.data.role.id },
      data: { permissions: ["shipments.view", "requests.decide"] },
    });
    const w = await worker(owner, r.data.role.id, "Piassa");
    const s = await mustSave(await login(PHONES.boleCounter));
    const ask = await call(await login(PHONES.boleManager), "POST", "/requests", {
      type: "REFUND",
      shipmentId: s.id,
      reason: "R24 test reason",
    });
    expect(ask.status).toBe(200);
    const t = await login(w.phone, "pass12345");
    expect([403, 404]).toContain(
      (await call(t, "POST", `/requests/${ask.data.request.id}`, { answer: "YES", note: "" })).status,
    );
    expect((await call(owner, "GET", `/requests?q=${s.code}`)).data.requests[0].status).toBe("WAITING");
  });
});

describe("R24-3 the second login code is for every strong account, not only the ready-made Owner role", () => {
  it("a custom role that sees all branches must use the authenticator app", async () => {
    const r = await role(owner, ["users.view", "users.manage", "prices.manage", "settings.manage"], true);
    const w = await worker(owner, r.data.role.id, null);
    const l = await call(null, "POST", "/auth/login", { phone: w.phone, password: "pass12345" }, ip());
    expect(l.status).toBe(200);
    expect(l.data.token).toBeUndefined();
    expect(l.data.step).toBe("setup");
  });
  it("one-branch roles still log in with the password only (no change)", async () => {
    const l = await call(null, "POST", "/auth/login", { phone: PHONES.boleManager, password: "demo1234" }, ip());
    expect(l.data.token).toBeTruthy();
  });
});

describe("R24-4 getting a strong role logs out the old sessions (so the code is asked)", () => {
  it("a counter worker made owner must log in again with the code", async () => {
    const roles = (await call(owner, "GET", "/roles")).data.roles;
    const counterRole = roles.find((r: Role) => r.key === "counter_worker");
    const ownerRole = roles.find((r: Role) => r.key === "owner");
    const w = await worker(owner, counterRole.id);
    const t = await login(w.phone, "pass12345");
    expect((await call(owner, "PATCH", `/users/${w.id}`, { roleId: ownerRole.id, branchId: null })).status).toBe(200);
    expect((await call(t, "GET", "/auth/me")).status).toBe(401);
  });
  it("ticking 'Sees all branches' on a role logs out its workers", async () => {
    const r = await role(owner, ["shipments.view"]);
    const w = await worker(owner, r.data.role.id);
    const t = await login(w.phone, "pass12345");
    expect((await call(owner, "PATCH", `/roles/${r.data.role.id}`, { allBranches: true })).status).toBe(200);
    expect((await call(t, "GET", "/auth/me")).status).toBe(401);
  });
});

describe("R24-5 the printed item list shows only what the branch may see", () => {
  it("another branch in the arrival city does not see items for Bole", async () => {
    const s = await mustSave(await login(PHONES.direCounter), { to: "Bole" });
    const b = await sendToAirport([s.id], "Bole", PHONES.direManager);
    const page = async (t: string) =>
      (await (await fetch(`${BASE}/print/batch/${b.id}`, { headers: { cookie: `cms_session=${t}` } })).text()).includes(
        s.code,
      );
    expect(await page(await login(PHONES.piassaCounter))).toBe(false);
    expect(await page(await login(PHONES.boleCounter))).toBe(true);
    expect(await page(await login(PHONES.direManager))).toBe(true);
  });
});

describe("R24-6 the owner can make a role with the driver permission", () => {
  it("like giving the ready-made Driver role, which the owner can already do", async () => {
    const r = await role(owner, ["trips.drive", "scan.do"]);
    expect(r.status).toBe(200);
    expect(r.data.role.permissions).toContain("trips.drive");
  });
});

describe("R24-7 your own password is changed only with your old password", () => {
  it("the workers page 'set password' cannot be used on yourself (it skipped the old password)", async () => {
    const r = await role(owner, ["users.view", "users.manage"]);
    const w = await worker(owner, r.data.role.id);
    const t = await login(w.phone, "pass12345");
    expect((await call(t, "POST", `/users/${w.id}/password`, { password: "newpass123" })).status).toBe(403);
    expect((await call(t, "GET", "/auth/me")).status).toBe(200);
  });
});
