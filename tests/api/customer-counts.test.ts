// Customers page: a branch sees only ITS OWN numbers for a customer, and the real total.
// Setup: one customer sends 1 item from Piassa and 2 items from Bole.
import { describe, it, expect, beforeAll } from "vitest";
import { call, login, PHONES, mustSave, randomPhone } from "./helpers";

let phone: string;
let name: string;

beforeAll(async () => {
  phone = randomPhone();
  name = `Count Customer ${Date.now()}`;
  const sender = { phone, name };
  const piassa = await login(PHONES.piassaCounter);
  const bole = await login(PHONES.boleCounter);
  await mustSave(piassa, { to: "Mekelle Center", extra: { sender } });
  await mustSave(bole, { to: "Dire Dawa Center", extra: { sender } });
  await mustSave(bole, { to: "Dire Dawa Center", extra: { sender } });
});

const find = async (token: string) => {
  const r = await call(token, "GET", `/customers?q=${encodeURIComponent(name)}`);
  expect(r.status).toBe(200);
  return r.data.customers.find((c: any) => c.name === name);
};

describe("customer numbers per branch", () => {
  it("Piassa sees only the 1 item sent at Piassa", async () => {
    const c = await find(await login(PHONES.piassaManager));
    expect(c._count).toEqual({ sent: 1, received: 0 });
  });

  it("Bole sees only the 2 items sent at Bole", async () => {
    const c = await find(await login(PHONES.boleManager));
    expect(c._count).toEqual({ sent: 2, received: 0 });
  });

  it("the owner sees all 3 items", async () => {
    const c = await find(await login(PHONES.owner));
    expect(c._count).toEqual({ sent: 3, received: 0 });
  });
});

describe("customer total", () => {
  it("the list gives the real total of customers, not only the 100 shown", async () => {
    const owner = await login(PHONES.owner);
    const r = await call(owner, "GET", "/customers");
    expect(r.data.customers).toHaveLength(100);
    expect(r.data.total).toBeGreaterThan(100); // the demo has 160+ customers
  });

  it("a branch total counts only its own customers", async () => {
    const bole = (await call(await login(PHONES.boleManager), "GET", "/customers")).data.total;
    const owner = (await call(await login(PHONES.owner), "GET", "/customers")).data.total;
    expect(bole).toBeGreaterThan(0);
    expect(bole).toBeLessThan(owner);
  });
});
