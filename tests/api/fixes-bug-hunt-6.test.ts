// Bugs found in the bug hunt of 30 Dec 2026 (see docs/DECISIONS.md).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PHONES, branch, call, freshCode, login, mustSave, payType, randomPhone, shipment } from "./helpers";
import { testDb } from "./db";
import type { Role } from "./types";

describe("strange input gives a clear answer, never error 500", () => {
  let owner: string;
  beforeAll(async () => {
    owner = await login(PHONES.owner);
  });

  it("half an emoji in a text box is saved", async () => {
    const r = await call(await login(PHONES.direManager), "POST", "/money-out", {
      kind: "COST",
      what: "Tea",
      amount: 1,
      currency: "ETB",
      paymentTypeId: (await payType("Cash")).id,
      note: "Ali \ud83d", // a text that was cut in the middle of an emoji
      formKey: `hunt6-${Math.random()}`,
    });
    expect(r.status, JSON.stringify(r.data)).toBe(200);
  });
  it("a zero byte in the address of an item", async () => {
    for (const path of ["/shipments/%00", "/batches/%00", "/customers/a%00b", "/users/%00"])
      expect((await call(owner, "GET", path)).status, path).toBeLessThan(500);
  });
  it("the year 0", async () => {
    for (const path of ["/shipments?from=0000-01-01", "/money-out?from=0000-01-01", "/money-check?day=0000-01-01"]) {
      const r = await call(owner, "GET", path);
      expect([200, 400], `${path} ${JSON.stringify(r.data)}`).toContain(r.status);
    }
  });
  it("a sort with the name of a part of the language", async () => {
    expect((await call(owner, "GET", "/shipments?sort=constructor")).status).toBe(400);
    expect((await call(owner, "GET", "/shipments?sort=code")).status).toBe(200);
  });
  it("a very big place number of a category", async () => {
    const c = await testDb.category.findFirstOrThrow();
    expect((await call(owner, "PATCH", `/categories/${c.id}`, { sort: 1e12 })).status).toBe(400);
  });
});

describe("money out: the same form again", () => {
  it("another pay type or note is not saved, and says so", async () => {
    const t = await login(PHONES.direManager);
    const form = {
      kind: "COST",
      what: "Fuel",
      amount: 12.5,
      currency: "ETB",
      paymentTypeId: (await payType("Cash")).id,
      note: "car 1",
      formKey: `hunt6-${Math.random()}`,
    };
    expect((await call(t, "POST", "/money-out", form)).status).toBe(200);
    expect((await call(t, "POST", "/money-out", form)).status).toBe(200); // the same again: one line, no problem
    expect((await call(t, "POST", "/money-out", { ...form, note: "car 2" })).status).toBe(409);
    const other = await call(t, "POST", "/money-out", { ...form, paymentTypeId: (await payType("telebirr")).id });
    expect(other.status).toBe(409);
    expect(await testDb.moneyOut.count({ where: { formKey: { endsWith: form.formKey } } })).toBe(1);
  });
});

describe("flight batch: taking out an item that a coworker took out already", () => {
  it("does not say that a box is with the airline", async () => {
    const m = await login(PHONES.boleManager);
    const id = (await mustSave(await login(PHONES.boleCounter))).id;
    const s = await shipment(id);
    const made = await call(m, "POST", "/batches", { toCityId: s.toCityId, shipmentIds: [id] });
    expect(made.status, JSON.stringify(made.data)).toBe(200);
    const batchId = (await testDb.shipment.findUniqueOrThrow({ where: { id } })).batchId;
    const out = () => call(m, "POST", `/batches/${batchId}/items`, { remove: [id] });
    expect((await out()).data).toMatchObject({ removed: 1 });
    const again = await out();
    expect(again.data.removed).toBe(0);
    expect(again.data.message).toBeUndefined();
  });
});

describe("two branches with the same name in two cities", () => {
  it("the reports show the city, and do not mix them", async () => {
    const o = await login(PHONES.owner);
    const name = `Main ${Date.now()}`;
    const homes = [await branch("Bole"), await branch("Dire Dawa Center")];
    const ids: string[] = [];
    const cash = await payType("Cash");
    for (const home of homes) {
      const r = await call(o, "POST", "/branches", { name, cityId: home.cityId, address: "x", phone: "0911000000" });
      expect(r.status, JSON.stringify(r.data)).toBe(200);
      const b = await testDb.branch.findFirstOrThrow({ where: { name, cityId: home.cityId } });
      ids.push(b.id);
      const cost = await call(o, "POST", "/money-out", {
        branchId: b.id,
        kind: "COST",
        what: "Rent",
        amount: 10,
        currency: "ETB",
        paymentTypeId: cash.id,
        formKey: `hunt6-${Math.random()}`,
      });
      expect(cost.status, JSON.stringify(cost.data)).toBe(200);
    }
    const rows = (await call(o, "GET", "/reports/branch_money")).data.rows as { branch: string }[];
    const mine = rows.map((r) => r.branch).filter((b) => b?.startsWith(name));
    expect(new Set(mine).size).toBe(2);
    for (const b of mine) expect(b).toMatch(/ \(.+\)$/);
    await testDb.branch.updateMany({ where: { id: { in: ids } }, data: { active: false } });
  });
});

describe("smart report", () => {
  it("one day has no busiest and quietest day of the week", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const r = await call(await login(PHONES.owner), "GET", `/reports/smart?from=${today}&to=${today}`);
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.data.tips)).not.toContain("quietest day");
  });
});

describe("backup codes of the login", () => {
  afterAll(() => testDb.$disconnect());
  it("two codes at the same moment: both are used up", async () => {
    const sa = await login(PHONES.superAdmin);
    const role = (await call(sa, "GET", "/roles")).data.roles.find((r: Role) => r.key === "owner");
    let n = Math.floor(Math.random() * 60_000);
    const ip = () => ({ "x-forwarded-for": `10.99.${Math.floor(++n / 250)}.${n % 250}` });
    // The bug needs two answers at nearly the same time, so a few people try it.
    for (let i = 0; i < 4; i++) {
      const phone = randomPhone("+2519");
      const made = await call(sa, "POST", "/users", {
        name: "Codes Owner",
        phone,
        password: "owner-pass-1",
        roleId: role.id,
        branchId: (await branch("Bole")).id,
      });
      expect(made.status, JSON.stringify(made.data)).toBe(200);
      const ticket = async () =>
        (await call(null, "POST", "/auth/login", { phone, password: "owner-pass-1" }, ip())).data.ticket as string;
      const first = await ticket();
      const setup = await call(null, "POST", "/auth/2fa/setup", { ticket: first }, ip());
      const on = await call(
        null,
        "POST",
        "/auth/2fa/confirm",
        { ticket: first, code: await freshCode(phone, setup.data.secret) },
        ip(),
      );
      const codes = on.data.backupCodes as string[];
      const [a, b] = [await ticket(), await ticket()];
      const use = (t: string, code: string) =>
        call(null, "POST", "/auth/login/code", { ticket: t, code }, ip()).then((r) => r.status);
      const both = await Promise.all([use(a, codes[0]), use(b, codes[1])]);
      const used = both.filter((s) => s === 200).length;
      const left = await testDb.user.findUniqueOrThrow({ where: { phone }, select: { id: true, backupCodes: true } });
      expect(left.backupCodes).toHaveLength(10 - used);
      await testDb.user.update({ where: { id: left.id }, data: { active: false } });
    }
  });
});
