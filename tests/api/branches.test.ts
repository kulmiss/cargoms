// Part A.4: each branch sees ONLY its own items, customers and money.
// Setup: an item Piassa (Addis) -> Mekelle, with new customers. Bole and Dire Dawa have nothing to do with it.
import { describe, it, expect, beforeAll } from "vitest";
import { call, login, PHONES, mustSave, branch, randomPhone, sendToAirport } from "./helpers";
import type { User } from "./types";

let item: { id: string; code: string };
let custName: string;
let custPhone: string;
let batchId: string;
let bole: string, dire: string, piassa: string;

beforeAll(async () => {
  const p = await login(PHONES.piassaCounter);
  custName = `Secret Customer ${Date.now()}`;
  custPhone = randomPhone();
  item = await mustSave(p, {
    to: "Mekelle Center",
    extra: { sender: { phone: custPhone, name: custName }, receiver: { phone: randomPhone(), name: custName + " R" } },
  });
  batchId = (await sendToAirport([item.id], "Mekelle Center", PHONES.piassaManager)).id;
  bole = await login(PHONES.boleCounter);
  dire = await login(PHONES.direManager);
  piassa = p;
});

describe("branch walls", () => {
  it("the own branch CAN see it (control)", async () => {
    expect((await call(piassa, "GET", `/shipments/${item.id}`)).status).toBe(200);
    expect(
      (await call(piassa, "GET", `/customers?q=${encodeURIComponent(custName)}`)).data.customers.length,
    ).toBeGreaterThan(0);
  });

  it("other branch cannot open the item by id or by code", async () => {
    expect((await call(bole, "GET", `/shipments/${item.id}`)).status).toBe(404);
    expect((await call(bole, "GET", `/shipments/${item.code}`)).status).toBe(404);
    expect((await call(dire, "GET", `/shipments/${item.id}`)).status).toBe(404);
  });

  it("other branch does not get it in lists or search", async () => {
    const list = await call(bole, "GET", `/shipments?q=${item.code}`);
    expect(list.data.shipments).toHaveLength(0);
    const s = await call(bole, "GET", `/search?q=${item.code}`);
    expect(s.data.shipments).toHaveLength(0);
    const p = await call(dire, "GET", `/pickup?q=${item.code}`);
    expect(p.data.shipments).toHaveLength(0);
  });

  it("other branch cannot see the customers of another branch", async () => {
    const r = await call(bole, "GET", `/customers?q=${encodeURIComponent(custName)}`);
    expect(r.data.customers).toHaveLength(0);
    const byPhone = await call(bole, "GET", `/customers?q=${custPhone}`);
    expect(byPhone.data.customers).toHaveLength(0);
    const s = await call(bole, "GET", `/search?q=${encodeURIComponent(custName)}`);
    expect(s.data.customers).toHaveLength(0);
  });

  it("other branch cannot change a customer of another branch", async () => {
    const cid = (await call(piassa, "GET", `/customers?q=${encodeURIComponent(custName)}`)).data.customers[0].id;
    const m = await login(PHONES.boleManager);
    expect((await call(m, "PATCH", `/customers/${cid}`, { name: "Changed by Bole" })).status).toBe(404);
  });

  it("other branch cannot change, pay, cancel or ask a refund for the item", async () => {
    const m = await login(PHONES.boleManager);
    expect((await call(m, "PATCH", `/shipments/${item.id}`, { note: "x" })).status).toBe(404);
    expect((await call(m, "POST", `/shipments/${item.id}/pay`, { paymentTypeId: "x" })).status).toBe(404);
    expect((await call(m, "POST", `/shipments/${item.id}/cancel`, { reason: "hack" })).status).toBe(404);
    expect((await call(m, "POST", `/requests`, { type: "REFUND", shipmentId: item.id, reason: "hack" })).status).toBe(
      404,
    );
  });

  it("other branch cannot open the batch or its missing list", async () => {
    const m = await login(PHONES.boleManager); // same city as Piassa, but another branch
    expect((await call(dire, "GET", `/batches/${batchId}`)).status).toBe(404);
    expect((await call(dire, "GET", `/batches/${batchId}/missing`)).status).toBe(404);
    expect([403, 404]).toContain(
      (await call(m, "POST", `/batches/${batchId}/items`, { add: [], remove: [item.id] })).status,
    );
  });

  it("other branch cannot finish the arrival scan of a batch that is not coming to it", async () => {
    const r = await call(dire, "PUT", "/scan", { batchId });
    expect(r.status).toBe(404);
  });

  it("other branch cannot read another branch's money", async () => {
    const pb = await branch("Piassa");
    const mc = await call(dire, "GET", `/money-check?branchId=${pb.id}`);
    expect(mc.status === 200 ? (mc.data.branch?.id ?? mc.data.branchId) : null).not.toBe(pb.id);
    const rep = await call(dire, "GET", `/reports/money?branchId=${pb.id}`);
    if (rep.status === 200) expect(JSON.stringify(rep.data)).not.toContain("Piassa");
    const h = await call(dire, "GET", `/money-check/history?branchId=${pb.id}`);
    for (const c of h.data.checks ?? []) expect(c.branchId).not.toBe(pb.id);
  });

  it("other branch cannot see the activity or messages of another branch", async () => {
    const pb = await branch("Piassa");
    const act = await call(dire, "GET", `/activity?branchId=${pb.id}&q=${item.code}`);
    expect(JSON.stringify(act.data)).not.toContain(item.code);
  });

  it("a branch manager cannot list the workers of another branch", async () => {
    const m = await login(PHONES.boleManager);
    const dd = await branch("Dire Dawa Center");
    const r = await call(m, "GET", `/users?branchId=${dd.id}`);
    expect(r.data.users.map((u: User) => u.phone)).not.toContain(PHONES.direCounter);
  });

  it("a scanner CHECK of another branch's item says nothing", async () => {
    const r = await call(bole, "POST", "/scan", { text: item.code, step: "CHECK" });
    expect(r.status).toBe(403);
  });
});
