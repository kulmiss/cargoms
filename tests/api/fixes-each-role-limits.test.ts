// Bug fixes from round 23: the system tested as each role (who may see and change what).
// Each test failed BEFORE its fix. The code in each test name (like R23-1) is the bug-hunt round and bug number (evidence: bug-hunt/evidence/R23-*).
import { describe, it, expect, beforeAll } from "vitest";
import { call, login, PHONES, branch, saveItem, mustSave, sendToAirport, readyItem, payType } from "./helpers";
import { testDb } from "./db";
import type { Alert, BatchRow, Role } from "./types";

const newPhone = () => "+251911" + String(Math.floor(Math.random() * 1e6)).padStart(6, "0");

/** A role and one worker with it. allBranches = no branch. */
async function makeWorker(maker: string, permissions: string[], opts: { branch?: string; allBranches?: boolean } = {}) {
  const r = await call(maker, "POST", "/roles", {
    name: `R23 ${Math.random().toString(36).slice(2, 10)}`,
    permissions,
    allBranches: !!opts.allBranches,
  });
  if (r.status !== 200) throw new Error(JSON.stringify(r.data));
  const u = await call(maker, "POST", "/users", {
    name: "R23 Worker",
    phone: newPhone(),
    password: "pass12345",
    roleId: r.data.role.id,
    ...(opts.allBranches ? {} : { branchId: (await branch(opts.branch ?? "Bole")).id }),
  });
  if (u.status !== 200) throw new Error(JSON.stringify(u.data));
  return {
    id: u.data.user.id as string,
    phone: u.data.user.phone as string,
    roleId: r.data.role.id as string,
    token: () => login(u.data.user.phone, "pass12345"),
  };
}

let owner: string, superAdmin: string;
beforeAll(async () => {
  owner = await login(PHONES.owner);
  superAdmin = await login(PHONES.superAdmin);
});

/** Since R24-1 a one-branch role cannot get "roles.manage" any more. These tests play an OLD role that has it. */
async function oldRoleEditor() {
  const w = await makeWorker(owner, ["shipments.view"]);
  await testDb.role.update({ where: { id: w.roleId }, data: { permissions: ["roles.manage", "shipments.view"] } });
  return w;
}

describe("R23-1 a one-branch worker who may edit roles cannot reach all branches", () => {
  it("cannot tick 'Sees all branches' on their own role, or on a new role", async () => {
    const w = await oldRoleEditor();
    const t = await w.token();
    expect((await call(t, "PATCH", `/roles/${w.roleId}`, { allBranches: true })).status).toBe(403);
    expect((await call(t, "GET", "/auth/me")).data.user.allBranches).toBe(false);
    expect(
      (await call(t, "POST", "/roles", { name: `R23 all ${Math.random()}`, permissions: [], allBranches: true }))
        .status,
    ).toBe(403);
  });
  it("cannot change a role that can do more than their own (it is used in every branch)", async () => {
    const w = await oldRoleEditor();
    const t = await w.token();
    const bm = (await call(owner, "GET", "/roles")).data.roles.find((r: Role) => r.key === "branch_manager");
    const r = await call(t, "PATCH", `/roles/${bm.id}`, {
      permissions: bm.permissions.filter((p: string) => p !== "pickup.do"),
    });
    expect(r.status).toBe(403);
    expect(
      (await call(owner, "GET", "/roles")).data.roles.find((x: Role) => x.key === "branch_manager").permissions,
    ).toContain("pickup.do");
  });
});

describe("R23-2/3/4 the owner cannot use accounts that are stronger than the owner", () => {
  it("cannot set the password or phone of a worker whose role can do more (made by the super admin)", async () => {
    const tech = await makeWorker(superAdmin, ["features.manage", "users.view"], { allBranches: true });
    expect((await call(owner, "POST", `/users/${tech.id}/password`, { password: "taken12345" })).status).toBe(403);
    expect((await call(owner, "PATCH", `/users/${tech.id}`, { phone: newPhone() })).status).toBe(403);
    expect((await call(owner, "POST", `/users/${tech.id}/logout-all`)).status).toBe(403);
  });
  it("cannot give that stronger role to a new worker or to themselves", async () => {
    const tech = await makeWorker(superAdmin, ["features.manage", "users.view"], { allBranches: true });
    const r = await call(owner, "POST", "/users", {
      name: "Owner friend",
      phone: newPhone(),
      password: "pass12345",
      roleId: tech.roleId,
    });
    expect(r.status).toBe(403);
    const me = (await call(owner, "GET", "/auth/me")).data.user;
    expect((await call(owner, "PATCH", `/users/${me.id}`, { roleId: tech.roleId })).status).toBe(403);
  });
  it("cannot open the super admin's details (phone, devices, internet addresses) by link", async () => {
    const sa = (await call(superAdmin, "GET", "/auth/me")).data.user;
    expect((await call(owner, "GET", `/users/${sa.id}`)).status).toBe(404);
  });
});

describe("R23-5 the home page shows money only to people who may see money", () => {
  it("a role that only makes flight batches does not get the branch money", async () => {
    const w = await makeWorker(owner, ["shipments.view", "batches.view", "batches.manage"]);
    const d = await call(await w.token(), "GET", "/dashboard");
    expect(d.status).toBe(200);
    expect(d.data.moneyToday).toEqual([]);
    expect(d.data.chart.money).toEqual([]);
  });
  it("a driver gets no home page numbers at all (no shipments, no money)", async () => {
    const d = await call(await login(PHONES.boleDriver), "GET", "/dashboard");
    expect(d.status).toBe(403);
  });
  it("the branch manager still sees the branch income (control)", async () => {
    const m = await login(PHONES.boleManager);
    const c = await login(PHONES.boleCounter);
    await mustSave(c);
    const d = await call(m, "GET", "/dashboard");
    expect(d.data.role).toBe("manager");
    expect(d.data.moneyToday.length).toBeGreaterThan(0);
  });
});

describe("R23-6/7 'Take payments' is needed for every way of taking money", () => {
  it("a role without it cannot save a 'sender pays' item (that takes money)", async () => {
    const w = await makeWorker(owner, ["shipments.view", "shipments.create"]);
    const t = await w.token();
    const r = await saveItem(t);
    expect(r.status).toBe(403);
    expect(r.data.error).toMatch(/Receiver pays/);
    expect((await saveItem(t, { payer: "RECEIVER" })).status).toBe(200);
  });
  it("a role without it cannot take the money at pickup", async () => {
    const w = await makeWorker(owner, ["shipments.view", "pickup.do"], { branch: "Dire Dawa Center" });
    const s = await readyItem({ payer: "RECEIVER" });
    const cash = await payType("Cash");
    const r = await call(await w.token(), "POST", `/shipments/${s.id}/pickup`, {
      idChecked: true,
      who: "receiver",
      payment: { paymentTypeId: cash.id },
    });
    expect(r.status).toBe(403);
    // A paid item can still be handed out by this role.
    const paid = await readyItem();
    expect(
      (await call(await w.token(), "POST", `/shipments/${paid.id}/pickup`, { idChecked: true, who: "receiver" }))
        .status,
    ).toBe(200);
  });
});

describe("R23-8 the airline cost is for managers and the owner", () => {
  it("counter workers (sending branch and arrival branch) do not get it", async () => {
    const m = await login(PHONES.boleManager);
    const s = await mustSave(await login(PHONES.boleCounter));
    const b = await sendToAirport([s.id]);
    await call(m, "PATCH", `/batches/${b.id}`, { airlineCost: 5000, costCurrency: "ETB" });
    for (const phone of [PHONES.boleCounter, PHONES.direCounter]) {
      const t = await login(phone);
      expect((await call(t, "GET", `/batches/${b.id}`)).data.batch.airlineCost).toBeNull();
      const list = (await call(t, "GET", "/batches")).data.batches;
      expect(list.every((x: BatchRow) => x.airlineCost == null)).toBe(true);
    }
    expect((await call(m, "GET", `/batches/${b.id}`)).data.batch.airlineCost).toBe(5000);
    expect((await call(owner, "GET", `/batches/${b.id}`)).data.batch.airlineCost).toBe(5000);
  });
});

describe("R23-9 the driver cannot change the waybill after the batch is finished", () => {
  it("is refused when the batch is done", async () => {
    const m = await login(PHONES.boleManager);
    const dr = await login(PHONES.boleDriver);
    const me = (await call(dr, "GET", "/auth/me")).data.user;
    const s = await mustSave(await login(PHONES.boleCounter));
    const b = await call(m, "POST", "/batches", {
      toCityId: (await branch("Dire Dawa Center")).cityId,
      flightNumber: "ET230",
      shipmentIds: [s.id],
    });
    expect((await call(m, "POST", `/batches/${b.data.batch.id}/driver`, { side: "OUT", driverId: me.id })).status).toBe(
      200,
    );
    expect((await call(m, "POST", `/batches/${b.data.batch.id}/status`, { to: "AT_AIRPORT" })).status).toBe(200);
    expect((await call(dr, "POST", `/trips/${b.data.batch.id}/waybill`, { awbNumber: "071-11111" })).status).toBe(200);
    expect(
      (await call(await login(PHONES.direCounter), "POST", "/scan", { text: `${s.code}-1`, step: "BRANCH_IN" })).status,
    ).toBe(200);
    expect((await call(owner, "GET", `/batches/${b.data.batch.id}`)).data.batch.status).toBe("DONE");
    expect((await call(dr, "POST", `/trips/${b.data.batch.id}/waybill`, { awbNumber: "999-99999" })).status).toBe(400);
  });
});

describe("R23-10 the owner's answer to a refund goes only to people who ask for refunds", () => {
  it("the driver of that branch does not get it; the manager does", async () => {
    const m = await login(PHONES.boleManager);
    const s = await mustSave(await login(PHONES.boleCounter));
    const ask = await call(m, "POST", "/requests", {
      type: "REFUND",
      shipmentId: s.id,
      reason: "Customer changed mind",
    });
    expect(ask.status).toBe(200);
    expect(
      (await call(owner, "POST", `/requests/${ask.data.request.id}`, { answer: "NO", note: "R23 test" })).status,
    ).toBe(200);
    const titles = async (t: string) =>
      (await call(t, "GET", `/alerts?q=${s.code}`)).data.alerts.map((a: Alert) => a.title);
    expect(await titles(m)).toHaveLength(1);
    expect(await titles(await login(PHONES.boleDriver))).toHaveLength(0);
  });
});

describe("R23-11 a role always gets what it needs to use its permissions", () => {
  it("'Add and change workers' also gives 'See workers' (else the Workers page is hidden)", async () => {
    const r = await call(owner, "POST", "/roles", {
      name: `R23 needs ${Math.random()}`,
      permissions: ["users.manage", "reports.export", "customers.edit", "shipments.discount"],
    });
    expect(r.status).toBe(200);
    expect(r.data.role.permissions).toEqual(
      expect.arrayContaining(["users.view", "reports.view", "customers.view", "shipments.create", "shipments.view"]),
    );
    const p = await call(owner, "PATCH", `/roles/${r.data.role.id}`, { permissions: ["users.unlock"] });
    expect(p.data.role.permissions).toEqual(expect.arrayContaining(["users.unlock", "users.view"]));
  });
});
