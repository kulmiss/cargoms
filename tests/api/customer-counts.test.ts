// Customers page: a branch sees only ITS OWN numbers for a customer, and the real total.
// Setup: one customer sends 1 item from Piassa and 2 items from Bole.
import { describe, it, expect, beforeAll } from "vitest";
import { call, login, PHONES, mustSave, randomPhone } from "./helpers";
import type { Customer } from "./types";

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
  return r.data.customers.find((c: Customer) => c.name === name);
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

describe("customer pages (Next and Previous)", () => {
  it("page 2 gives the next customers, and every customer can be reached", async () => {
    const owner = await login(PHONES.owner);
    const p1 = (await call(owner, "GET", "/customers?page=1&take=25")).data;
    const p2 = (await call(owner, "GET", "/customers?page=2&take=25")).data;
    expect(p1.customers).toHaveLength(25);
    expect(p2.customers).toHaveLength(25);
    expect(p2.total).toBe(p1.total);
    const ids1 = new Set(p1.customers.map((c: Customer) => c.id));
    expect(p2.customers.some((c: Customer) => ids1.has(c.id))).toBe(false);
    // Walk all pages: we get exactly "total" different customers.
    const all = new Set<string>();
    for (let page = 1; page <= p1.pages; page++) {
      for (const c of (await call(owner, "GET", `/customers?page=${page}&take=100`)).data.customers) all.add(c.id);
    }
    expect(all.size).toBe(p1.total);
  });

  it("sort by name works on the server, across pages", async () => {
    const owner = await login(PHONES.owner);
    const p1 = (await call(owner, "GET", "/customers?page=1&take=50&sort=name&order=asc")).data.customers.map(
      (c: Customer) => c.name,
    );
    const p2 = (await call(owner, "GET", "/customers?page=2&take=50&sort=name&order=asc")).data.customers.map(
      (c: Customer) => c.name,
    );
    expect(p1.at(-1).localeCompare(p2[0], "en", { sensitivity: "base" })).toBeLessThanOrEqual(0);
    expect((await call(owner, "GET", "/customers?sort=password")).status).toBe(400);
  });

  it("a branch never gets another branch's customer, on any page", async () => {
    const secret = `Piassa Only ${Date.now()}`;
    await mustSave(await login(PHONES.piassaCounter), {
      to: "Mekelle Center",
      extra: { sender: { phone: randomPhone(), name: secret } },
    });
    const bole = await login(PHONES.boleManager);
    const first = (await call(bole, "GET", "/customers?take=100")).data;
    for (let page = 1; page <= first.pages; page++) {
      const names = (await call(bole, "GET", `/customers?page=${page}&take=100`)).data.customers.map(
        (c: Customer) => c.name,
      );
      expect(names).not.toContain(secret);
    }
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
