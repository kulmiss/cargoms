// Part A.3: each role can ONLY open its own pages and data.
import { describe, it, expect, beforeAll } from "vitest";
import { call, login, PHONES, branch, randomPhone, mustSave } from "./helpers";
import type { Role, User } from "./types";

type Who = "superAdmin" | "owner" | "manager" | "counter" | "driver" | "nobody";
const WHO: Record<Exclude<Who, "nobody">, string> = {
  superAdmin: PHONES.superAdmin,
  owner: PHONES.owner,
  manager: PHONES.boleManager,
  counter: PHONES.boleCounter,
  driver: PHONES.boleDriver,
};

// [method, path, roles that MAY open it]
const MATRIX: [string, string, Who[]][] = [
  ["GET", "/shipments", ["superAdmin", "owner", "manager", "counter"]],
  ["GET", "/customers", ["superAdmin", "owner", "manager", "counter"]],
  ["GET", "/prices?from=x&to=y", ["superAdmin", "owner"]],
  ["GET", "/settings", ["superAdmin", "owner"]],
  ["GET", "/features", ["superAdmin"]],
  ["GET", "/users", ["superAdmin", "owner", "manager"]],
  ["GET", "/roles", ["superAdmin", "owner", "manager"]],
  ["GET", "/activity", ["superAdmin", "owner", "manager"]],
  ["GET", "/watchdog", ["superAdmin", "owner"]],
  ["GET", "/money-check/history", ["superAdmin", "owner", "manager"]],
  ["GET", "/reports", ["superAdmin", "owner", "manager"]],
  ["GET", "/messages", ["superAdmin", "owner"]],
  ["GET", "/requests", ["superAdmin", "owner", "manager"]],
  ["GET", "/batches", ["superAdmin", "owner", "manager", "counter"]],
  ["GET", "/pickup", ["superAdmin", "owner", "manager", "counter"]],
  ["GET", "/trips", ["superAdmin", "driver"]],
  ["GET", "/shipments/form-data", ["superAdmin", "owner", "manager", "counter"]],
  // The driver has no home page numbers (no shipments, no money). R23-5.
  ["GET", "/dashboard", ["superAdmin", "owner", "manager", "counter"]],
  ["GET", "/supplies", ["superAdmin", "owner", "manager"]],
  ["GET", "/supplies/sends", ["superAdmin", "owner", "manager"]],
];

const tokens: Record<string, string | null> = { nobody: null };
beforeAll(async () => {
  for (const [k, phone] of Object.entries(WHO)) tokens[k] = await login(phone);
});

describe("role access matrix (API)", () => {
  for (const [method, path, allowed] of MATRIX) {
    for (const who of ["superAdmin", "owner", "manager", "counter", "driver", "nobody"] as Who[]) {
      const may = allowed.includes(who);
      it(`${who} ${may ? "CAN" : "cannot"} ${method} ${path}`, async () => {
        const r = await call(tokens[who], method, path);
        if (may) expect(r.status, JSON.stringify(r.data)).toBeLessThan(400);
        else expect(r.status).toBe(who === "nobody" ? 401 : 403);
      });
    }
  }
});

describe("no one can give themselves more power", () => {
  it("counter cannot change prices, roles, settings or workers", async () => {
    const c = tokens.counter;
    expect((await call(c, "PUT", "/prices", { prices: [] })).status).toBe(403);
    expect((await call(c, "POST", "/roles", { name: "Hacker", permissions: ["prices.manage"] })).status).toBe(403);
    expect((await call(c, "PATCH", "/settings", { branding: { name: "x" } })).status).toBe(403);
    expect(
      (await call(c, "POST", "/users", { name: "X", phone: randomPhone(), password: "123456", roleId: "x" })).status,
    ).toBe(403);
  });

  it("driver cannot see money, customers or shipments", async () => {
    const d = tokens.driver;
    const s = await mustSave(tokens.counter!);
    expect((await call(d, "GET", `/shipments/${s.id}`)).status).toBe(403);
    expect((await call(d, "POST", `/shipments/${s.id}/pay`, { paymentTypeId: "x" })).status).toBe(403);
    expect((await call(d, "GET", "/search?q=ADD")).data.shipments ?? []).toHaveLength(0);
    expect((await call(d, "GET", "/search?q=Test")).data.customers ?? []).toHaveLength(0);
  });

  it("owner cannot make a super admin, or change the super admin role", async () => {
    const o = tokens.owner;
    const roles = (await call(tokens.superAdmin, "GET", "/roles")).data.roles;
    const sa = roles.find((r: Role) => r.isSuperAdmin);
    expect(
      (
        await call(o, "POST", "/users", {
          name: "Evil",
          phone: "+251" + randomPhone("9").slice(1, 10),
          password: "123456",
          roleId: sa.id,
        })
      ).status,
    ).toBe(403);
    expect((await call(o, "PATCH", `/roles/${sa.id}`, { permissions: [] })).status).toBe(403);
  });

  it("a worker who manages workers of ONE branch cannot change workers of another branch", async () => {
    const sa = tokens.superAdmin;
    const role = await call(sa, "POST", "/roles", {
      name: `Branch admin ${Date.now()}`,
      description: "test",
      permissions: ["users.view", "users.manage"],
      allBranches: false,
    });
    expect(role.status).toBe(200);
    const bole = await branch("Bole");
    const phone = randomPhone();
    const u = await call(sa, "POST", "/users", {
      name: "Branch Admin",
      phone,
      password: "demo1234",
      roleId: role.data.role.id,
      branchId: bole.id,
    });
    expect(u.status).toBe(200);
    const t = await login(u.data.user.phone);
    const allRoles = (await call(sa, "GET", "/roles")).data.roles;
    const roles = () => allRoles;
    const users = (await call(sa, "GET", "/users")).data.users;
    const dire = users.find((x: User) => x.phone === PHONES.direCounter);
    // change the name of a Dire Dawa worker
    expect((await call(t, "PATCH", `/users/${dire.id}`, { name: "Hacked" })).status).toBe(404);
    // set a password for a Dire Dawa worker (would let them log in as that worker)
    expect((await call(t, "POST", `/users/${dire.id}/password`, { password: "hacked1" })).status).toBe(404);
    // move themselves to another branch
    const me = (await call(t, "GET", "/auth/me")).data.user;
    const dd = await branch("Dire Dawa Center");
    expect((await call(t, "PATCH", `/users/${me.id}`, { branchId: dd.id })).status).toBe(403);
    // give a new worker (or themselves) the Owner role = power over all branches
    const owner = roles().find((r: Role) => r.key === "owner");
    expect(
      (
        await call(t, "POST", "/users", {
          name: "New Boss",
          phone: randomPhone(),
          password: "demo1234",
          roleId: owner.id,
          branchId: bole.id,
        })
      ).status,
    ).toBe(403);
    expect((await call(t, "PATCH", `/users/${me.id}`, { roleId: owner.id })).status).toBe(403);
    // the Dire Dawa worker can still log in with the old password
    expect((await call(null, "POST", "/auth/login", { phone: PHONES.direCounter, password: "demo1234" })).status).toBe(
      200,
    );
  });
});
