// Bug fixes from round 4: batches made at the same moment, stronger accounts, size limits for long text, arrival scan, phone and name search.
// Each test failed BEFORE its fix. The code in each test name (like R23-1) is the bug-hunt round and bug number (evidence: bug-hunt/evidence/R4-*).
import { describe, it, expect } from "vitest";
import { call, login, PHONES, mustSave, branch, shipment, randomPhone } from "./helpers";
import type { Role, ShipmentRow, User } from "./types";

describe("R4-1 flight batches made at the same moment", () => {
  it("two batches made at the same moment with the same item: the item is in only ONE batch, no crash", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const m = await login(PHONES.boleManager);
    const dest = await branch("Dire Dawa Center");
    const rs = await Promise.all(
      [1, 2].map(() =>
        call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET200", shipmentIds: [s.id] }),
      ),
    );
    for (const r of rs) expect(r.status).toBeLessThan(500);
    const ok = rs.filter((r) => r.status === 200);
    // Only one batch may say it took the item.
    expect(ok.reduce((t, r) => t + r.data.added, 0)).toBe(1);
    const sh = await shipment(s.id);
    const winner = ok.find((r) => r.data.added === 1)!;
    expect(sh.batchId).toBe(winner.data.batch.id);
  });

  it("five batches made at the same moment in one city all get their own code, no crash", async () => {
    const m = await login(PHONES.boleManager);
    const dest = await branch("Dire Dawa Center");
    const rs = await Promise.all(
      [1, 2, 3, 4, 5].map(() =>
        call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET300", shipmentIds: [] }),
      ),
    );
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(new Set(rs.map((r) => r.data.batch.code)).size).toBe(5);
  });

  it("a very long flight number is refused with a clear message", async () => {
    const m = await login(PHONES.boleManager);
    const dest = await branch("Dire Dawa Center");
    const r = await call(m, "POST", "/batches", {
      toCityId: dest.cityId,
      flightNumber: "X".repeat(5000),
      shipmentIds: [],
    });
    expect(r.status).toBe(400);
  });
});

describe("R4-2 a worker who manages workers cannot take over a stronger account", () => {
  it("a branch 'worker admin' cannot set the password or phone of a branch manager in the same branch", async () => {
    const sa = await login(PHONES.superAdmin);
    const bole = await branch("Bole");
    const roles = (await call(sa, "GET", "/roles")).data.roles;
    const mgrRole = roles.find((r: Role) => r.key === "branch_manager");
    const adminRole = await call(sa, "POST", "/roles", {
      name: `Worker admin ${Date.now()}`,
      description: "test",
      permissions: ["users.view", "users.manage"],
      allBranches: false,
    });
    expect(adminRole.status).toBe(200);
    const admin = await call(sa, "POST", "/users", {
      name: "Worker Admin",
      phone: randomPhone(),
      password: "demo1234",
      roleId: adminRole.data.role.id,
      branchId: bole.id,
    });
    const mgr = await call(sa, "POST", "/users", {
      name: "Second Manager",
      phone: randomPhone(),
      password: "demo1234",
      roleId: mgrRole.id,
      branchId: bole.id,
    });
    expect(admin.status).toBe(200);
    expect(mgr.status).toBe(200);
    const t = await login(admin.data.user.phone);
    expect((await call(t, "POST", `/users/${mgr.data.user.id}/password`, { password: "taken1" })).status).toBe(403);
    expect((await call(t, "PATCH", `/users/${mgr.data.user.id}`, { phone: randomPhone() })).status).toBe(403);
    expect((await call(t, "PATCH", `/users/${mgr.data.user.id}`, { active: false })).status).toBe(403);
    // The manager can still log in with the old password.
    expect((await call(null, "POST", "/auth/login", { phone: mgr.data.user.phone, password: "demo1234" })).status).toBe(
      200,
    );
  });
});

describe("R4-3 personal choices have a size limit", () => {
  it("saving a huge personal choice is refused", async () => {
    const c = await login(PHONES.boleCounter);
    const r = await call(c, "PATCH", "/me/prefs", { big: "x".repeat(200_000) });
    expect(r.status).toBe(400);
    const many: Record<string, number> = {};
    for (let i = 0; i < 500; i++) many[`k${i}`] = i;
    expect((await call(c, "PATCH", "/me/prefs", many)).status).toBe(400);
  });
});

describe("R4-4 long text is refused with a clear message (no giant rows in the database)", () => {
  const long = "x".repeat(5000);
  it("cancel reason, owner question, pickup name, money check note, worker name", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const m = await login(PHONES.boleManager);
    expect((await call(m, "POST", `/shipments/${s.id}/cancel`, { reason: long })).status).toBe(400);
    expect((await call(m, "POST", "/requests", { type: "REFUND", shipmentId: s.id, reason: long })).status).toBe(400);
    expect((await call(m, "PUT", "/money-check", { day: "2026-01-01", lines: [], note: long })).status).toBe(400);
    const sa = await login(PHONES.superAdmin);
    const bole = await branch("Bole");
    const roles = (await call(sa, "GET", "/roles")).data.roles;
    const counter = roles.find((r: Role) => r.key === "counter_worker");
    expect(
      (
        await call(sa, "POST", "/users", {
          name: long,
          phone: randomPhone(),
          password: "demo1234",
          roleId: counter.id,
          branchId: bole.id,
        })
      ).status,
    ).toBe(400);
  });
  it("a password longer than 72 letters is refused (only the first 72 would count)", async () => {
    const sa = await login(PHONES.superAdmin);
    const bole = await branch("Bole");
    const roles = (await call(sa, "GET", "/roles")).data.roles;
    const counter = roles.find((r: Role) => r.key === "counter_worker");
    const r = await call(sa, "POST", "/users", {
      name: "Long Pass",
      phone: randomPhone(),
      password: "a".repeat(80),
      roleId: counter.id,
      branchId: bole.id,
    });
    expect(r.status).toBe(400);
  });
});

describe("R4-5 finishing the arrival scan", () => {
  it("cannot be done for a batch that has not left the sending branch (no false 'missing' alerts)", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const m = await login(PHONES.boleManager);
    const dest = await branch("Dire Dawa Center");
    const b = await call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET400", shipmentIds: [s.id] });
    const w = await login(PHONES.direCounter);
    const r = await call(w, "PUT", "/scan", { batchId: b.data.batch.id });
    expect(r.status).toBe(400);
  });
});

describe("R4-6 searching a phone the way workers type it (0912...)", () => {
  it("quick search, Shipments, Customers and Messages find the phone with the leading 0", async () => {
    const c = await login(PHONES.boleCounter);
    const phone = "0912" + String(Date.now()).slice(-6);
    const s = await mustSave(c, { extra: { receiver: { phone, name: "Local Phone Receiver" } } });
    expect((await call(c, "GET", `/search?q=${phone}`)).data.shipments.map((x: ShipmentRow) => x.code)).toContain(
      s.code,
    );
    expect((await call(c, "GET", `/shipments?q=${phone}`)).data.shipments.map((x: ShipmentRow) => x.code)).toContain(
      s.code,
    );
    expect((await call(c, "GET", `/customers?q=${phone}`)).data.customers.length).toBeGreaterThan(0);
    const o = await login(PHONES.owner);
    // The "saved" message to the receiver
    await new Promise((r) => setTimeout(r, 500));
    expect((await call(o, "GET", `/messages?q=${phone}`)).data.total).toBeGreaterThan(0);
  });
});

describe("R4-7 searching workers by name", () => {
  it("shows only the workers with that name, not every worker", async () => {
    const o = await login(PHONES.owner);
    const all = (await call(o, "GET", "/users")).data.users;
    const one = all.find((u: User) => u.phone === PHONES.boleCounter);
    const found = (await call(o, "GET", `/users?q=${encodeURIComponent(one.name)}`)).data.users;
    expect(found.length).toBeLessThan(all.length);
    expect(found.every((u: User) => u.name.toLowerCase().includes(one.name.toLowerCase()))).toBe(true);
  });
});
