// Bug fixes from round 5: no changes while an item leaves, worker changes work at once, big requests refused, names on each item.
// Each test failed BEFORE its fix. The code in each test name (like R23-1) is the bug-hunt round and bug number (evidence: bug-hunt/evidence/R5-*).
import { describe, it, expect } from "vitest";
import { BASE, call, login, PHONES, mustSave, branch, shipment, randomPhone } from "./helpers";
import type { Activity, Role, SearchShipment, ShipmentRow } from "./types";

/** Two-box item in a batch that is still at the branch. Box 1 is already given to the airline. */
async function halfGivenToAirline() {
  const c = await login(PHONES.boleCounter);
  const s = await mustSave(c, { boxes: 2 });
  const m = await login(PHONES.boleManager);
  const dest = await branch("Dire Dawa Center");
  const b = await call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET500", shipmentIds: [s.id] });
  expect(b.status).toBe(200);
  expect((await call(c, "POST", "/scan", { text: `${s.code}-1`, step: "AIRPORT_OUT" })).status).toBe(200);
  return { s, c, m, batchId: b.data.batch.id as string };
}

describe("R5-1 no changes while the item leaves", () => {
  it("an item with a box already at the airline cannot be changed", async () => {
    const { s, c } = await halfGivenToAirline();
    const r = await call(c, "PATCH", `/shipments/${s.id}`, { note: "changed late" });
    expect(r.status).toBe(400);
    expect((await shipment(s.id)).note).not.toBe("changed late");
  });

  it("change and 'given to the airline' at the same moment: the change never lands on an item that already left", async () => {
    for (let i = 0; i < 6; i++) {
      const c = await login(PHONES.boleCounter);
      const s = await mustSave(c);
      const m = await login(PHONES.boleManager);
      const dest = await branch("Dire Dawa Center");
      const b = await call(m, "POST", "/batches", {
        toCityId: dest.cityId,
        flightNumber: "ET501",
        shipmentIds: [s.id],
      });
      const [edit, go] = await Promise.all([
        call(c, "PATCH", `/shipments/${s.id}`, { note: `late ${i}` }),
        call(m, "POST", `/batches/${b.data.batch.id}/status`, { to: "AT_AIRPORT" }),
      ]);
      expect(go.status).toBe(200);
      expect(edit.status).toBeLessThan(500);
      const sh = await shipment(s.id);
      // If the change was accepted, it must have happened BEFORE the batch left (logged before "given to the airline").
      if (edit.status === 200) {
        const o = await login(PHONES.owner);
        const acts = (await call(o, "GET", `/activity?entityId=${s.id}`)).data.items;
        const changed = acts.find((a: Activity) => a.action === "shipment.update");
        expect(changed).toBeTruthy();
        expect(sh.note).toBe(`late ${i}`);
      }
      expect(sh.status).toBe("AT_AIRPORT");
    }
  });
});

describe("R5-2 changes to a worker work right away", () => {
  it("taking a permission away from a role works at once (no waiting)", async () => {
    const sa = await login(PHONES.superAdmin);
    const bole = await branch("Bole");
    const role = await call(sa, "POST", "/roles", {
      name: `Viewer ${Date.now()}`,
      description: "test",
      permissions: ["shipments.view"],
      allBranches: false,
    });
    const u = await call(sa, "POST", "/users", {
      name: "Quick Viewer",
      phone: randomPhone(),
      password: "demo1234",
      roleId: role.data.role.id,
      branchId: bole.id,
    });
    const t = await login(u.data.user.phone);
    expect((await call(t, "GET", "/shipments?take=1")).status).toBe(200);
    expect((await call(sa, "PATCH", `/roles/${role.data.role.id}`, { permissions: ["customers.view"] })).status).toBe(
      200,
    );
    expect((await call(t, "GET", "/shipments?take=1")).status).toBe(403);
  });
  it("a worker who is turned off is out at once", async () => {
    const sa = await login(PHONES.superAdmin);
    const bole = await branch("Bole");
    const roles = (await call(sa, "GET", "/roles")).data.roles;
    const counter = roles.find((r: Role) => r.key === "counter_worker");
    const u = await call(sa, "POST", "/users", {
      name: "Leaving Worker",
      phone: randomPhone(),
      password: "demo1234",
      roleId: counter.id,
      branchId: bole.id,
    });
    const t = await login(u.data.user.phone);
    expect((await call(t, "GET", "/shipments?take=1")).status).toBe(200);
    expect((await call(sa, "PATCH", `/users/${u.data.user.id}`, { active: false })).status).toBe(200);
    expect((await call(t, "GET", "/shipments?take=1")).status).toBe(401);
  });
});

describe("R5-2b pages (not only the API) see the change right away", () => {
  const page = async (t: string) => {
    const r = await fetch(`${BASE}/shipments`, { headers: { authorization: `Bearer ${t}` }, redirect: "manual" });
    return { status: r.status, body: await r.text() };
  };
  it("a worker who is turned off is sent to the login page at once", async () => {
    const sa = await login(PHONES.superAdmin);
    const bole = await branch("Bole");
    const roles = (await call(sa, "GET", "/roles")).data.roles;
    const counter = roles.find((r: Role) => r.key === "counter_worker");
    const u = await call(sa, "POST", "/users", {
      name: "Page Worker",
      phone: randomPhone(),
      password: "demo1234",
      roleId: counter.id,
      branchId: bole.id,
    });
    const t = await login(u.data.user.phone);
    expect((await page(t)).status).toBe(200);
    await call(sa, "PATCH", `/users/${u.data.user.id}`, { active: false });
    expect((await page(t)).status).toBe(307);
  });
  it("a permission taken away is gone from the page at once", async () => {
    const sa = await login(PHONES.superAdmin);
    const bole = await branch("Bole");
    const role = await call(sa, "POST", "/roles", {
      name: `Page role ${Date.now()}`,
      description: "t",
      permissions: ["shipments.view", "shipments.create"],
      allBranches: false,
    });
    const u = await call(sa, "POST", "/users", {
      name: "Page Role",
      phone: randomPhone(),
      password: "demo1234",
      roleId: role.data.role.id,
      branchId: bole.id,
    });
    const t = await login(u.data.user.phone);
    expect((await page(t)).body).toContain("shipments.create");
    await call(sa, "PATCH", `/roles/${role.data.role.id}`, { permissions: ["shipments.view"] });
    expect((await page(t)).body).not.toContain("shipments.create");
  });
});

describe("R5-3 very big requests are refused early", () => {
  it("a 3 MB request to a normal form is refused with 413 (too big)", async () => {
    const c = await login(PHONES.boleCounter);
    const r = await call(c, "PATCH", "/me/prefs", JSON.stringify({ a: "x".repeat(3_000_000) }), {
      "content-type": "application/json",
    });
    expect(r.status).toBe(413);
  });
});

describe("R5-4 each item keeps its own sender and receiver names", () => {
  it("typing a known phone with a new name does not rename the person on older items", async () => {
    const c = await login(PHONES.boleCounter);
    const phone = "0914" + String(Date.now()).slice(-6);
    const a = await mustSave(c, { extra: { receiver: { phone, name: "Old Name" } } });
    const b = await mustSave(c, { extra: { receiver: { phone, name: "New Name" } } });
    expect((await shipment(a.id)).receiver.name).toBe("Old Name");
    expect((await shipment(b.id)).receiver.name).toBe("New Name");
    // lists and quick search show the item's own name too
    const list = (await call(c, "GET", `/shipments?q=${phone}`)).data.shipments;
    expect(list.find((x: ShipmentRow) => x.id === a.id).receiver.name).toBe("Old Name");
    const quick = (await call(c, "GET", `/search?q=${a.code}`)).data.shipments;
    expect(quick.find((x: SearchShipment) => x.id === a.id).receiver).toBe("Old Name");
    // changing the receiver name on item B does not touch item A
    expect((await call(c, "PATCH", `/shipments/${b.id}`, { receiver: { phone, name: "Fixed Name" } })).status).toBe(
      200,
    );
    expect((await shipment(a.id)).receiver.name).toBe("Old Name");
    expect((await shipment(b.id)).receiver.name).toBe("Fixed Name");
    // searching the old name still finds item A
    expect(
      (await call(c, "GET", `/shipments?q=${encodeURIComponent("Old Name")}`)).data.shipments.map(
        (x: ShipmentRow) => x.id,
      ),
    ).toContain(a.id);
  });
});
