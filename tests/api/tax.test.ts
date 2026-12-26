// TIN and VAT: who may change it, VAT on top of the price, receipts, price fixes, refunds and the month report.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  BASE,
  branch,
  call,
  category,
  login,
  mustSave,
  payType,
  PHONES,
  readyItem,
  saveItem,
  shipment,
} from "./helpers";
import { testDb } from "./db";
import type { ReportRow } from "./types";

let admin: string, owner: string, counter: string, manager: string, ethiopia: string;
const ON = { tin: "0012345678", vatNo: "VAT-77", vatOn: true, vatPercent: 15 };
const OFF = { tin: "", vatNo: "", vatOn: false, vatPercent: 0 };
const setTax = (tax: unknown, token = admin, countryId = ethiopia) =>
  call(token, "PUT", "/settings/tax", { countryId, ...(tax as object) });
const receipt = async (id: string) =>
  (await (await fetch(`${BASE}/print/${id}`, { headers: { authorization: `Bearer ${counter}` } })).text()).replace(
    /<!-- -->/g,
    "",
  );
const vatRow = async (branchId: string) => {
  const r = await call(admin, "GET", `/reports/vat?branchId=${branchId}`);
  expect(r.status).toBe(200);
  const row = (r.data.rows as ReportRow[]).find((x) => x._total);
  return { items: Number(row?.items ?? 0), vat: Number(row?.vat ?? 0), total: Number(row?.total ?? 0) };
};

beforeAll(async () => {
  admin = await login(PHONES.superAdmin);
  owner = await login(PHONES.owner);
  counter = await login(PHONES.boleCounter);
  manager = await login(PHONES.boleManager);
  ethiopia = (await branch("Bole")).city.country.id;
  await setTax(OFF);
});
afterAll(async () => {
  await setTax(OFF);
});

describe("who may change TIN and VAT", () => {
  it("only the super admin at first", async () => {
    for (const t of [owner, manager, counter]) {
      expect((await setTax(ON, t)).status).toBe(403);
      expect((await call(t, "GET", "/settings/tax")).status).toBe(403);
    }
    // The other settings address does not take it either.
    await call(owner, "PATCH", "/settings", { tax: { [ethiopia]: ON } });
    const r = await call(admin, "GET", "/settings/tax");
    expect(r.data.countries.find((c: { id: string }) => c.id === ethiopia).tax).toEqual(OFF);
  });

  it("the super admin can give the right to a role; that role sees no other settings", async () => {
    const name = `Tax ${Date.now()}`;
    const oneBranch = await call(admin, "POST", "/roles", { name, permissions: ["tax.manage"], allBranches: false });
    expect(oneBranch.status).toBe(400);
    // The owner does not have the right, so the owner cannot give it.
    const byOwner = await call(owner, "POST", "/roles", { name, permissions: ["tax.manage"], allBranches: true });
    expect(byOwner.status).toBe(403);
    const role = await call(admin, "POST", "/roles", { name, permissions: ["tax.manage"], allBranches: true });
    expect(role.status).toBe(200);
    const phone = "+251911" + String(Date.now()).slice(-6);
    const made = await call(admin, "POST", "/users", {
      name: "Tax Person",
      phone,
      password: "pass12345",
      roleId: role.data.role.id,
    });
    expect(made.status).toBe(200);
    // A role that sees all branches needs the authenticator app: give the known test secret.
    await testDb.user.update({
      where: { phone },
      data: { totpSecret: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP", totpOnAt: new Date() },
    });
    const t = await login(phone, "pass12345");
    expect((await setTax({ ...OFF, tin: "111" }, t)).status).toBe(200);
    expect((await call(t, "GET", "/settings")).status).toBe(403);
    await setTax(OFF);
  });

  it("wrong numbers are refused", async () => {
    for (const bad of [
      { ...ON, vatPercent: 0 },
      { ...ON, vatPercent: -5 },
      { ...ON, vatPercent: 51 },
      { ...ON, vatPercent: 15.123 },
      { ...ON, vatPercent: null },
      { ...ON, tin: "<b>1</b>" },
      { ...ON, tin: "1".repeat(31) },
    ])
      expect((await setTax(bad)).status, JSON.stringify(bad)).toBe(400);
    expect((await setTax(ON, admin, "nope")).status).toBe(400);
  });

  it("two countries saved at the same moment both stay, and the log has the change", async () => {
    const other = (await branch("Mogadishu KM4")).city.country.id;
    await Promise.all([setTax(ON), setTax({ ...OFF, tin: "SO-1" }, admin, other)]);
    const { countries } = (await call(admin, "GET", "/settings/tax")).data;
    const tin = (id: string) => countries.find((c: { id: string }) => c.id === id).tax.tin;
    expect([tin(ethiopia), tin(other)]).toEqual([ON.tin, "SO-1"]);
    const log = await testDb.activityLog.findFirst({ where: { entityId: "tax" }, orderBy: { id: "desc" } });
    expect(log?.summary).toContain("Changed TIN and VAT of");
    // An old window that changes only the VAT number does not wipe the new TIN.
    const part = await call(admin, "PUT", "/settings/tax", { countryId: ethiopia, vatNo: "NEW" });
    expect(part.data.tax).toEqual({ ...ON, vatNo: "NEW" });
    await setTax(OFF, admin, other);
    await setTax(OFF);
  });
});

describe("VAT on an item", () => {
  it("off: no VAT. On: on top, after the discount. An old item and its receipt never change", async () => {
    const old = await mustSave(counter);
    const base = (await shipment(old.id)).total;
    expect((await shipment(old.id)).vat).toBe(0);
    expect((await setTax(ON)).status).toBe(200);

    const s = await shipment((await mustSave(counter)).id);
    const vat = Math.round(base * 15) / 100;
    expect(s).toMatchObject({ vatPercent: 15, vat, total: base + vat, paidAmount: base + vat, paid: true });

    const d = await saveItem(manager, { extra: { discount: 10, discountReason: "Good customer" } });
    expect((await shipment(d.data.shipment.id)).total).toBeCloseTo((base - 10) * 1.15, 2);

    const now = await receipt(s.id);
    expect(now).toContain(`TIN: ${ON.tin}`);
    expect(now).toContain(`VAT number: ${ON.vatNo}`);
    expect(now).toContain("VAT (15%)");
    const before = await receipt(old.id);
    expect(before).not.toContain("TIN:");
    expect(before).not.toContain("VAT (");

    // A new percent does not change the saved item.
    await setTax({ ...ON, tin: "999", vatPercent: 10 });
    expect((await shipment(s.id)).total).toBe(base + vat);
    expect(await receipt(s.id)).toContain(`TIN: ${ON.tin}`);
    await setTax(ON);
  });

  it("the save stops when VAT was turned on while the form was open", async () => {
    await setTax(OFF);
    const base = (await shipment((await mustSave(counter)).id)).total;
    await setTax(ON);
    const r = await saveItem(counter, { extra: { expectTotal: base } });
    expect(r.status).toBe(409);
    expect((await saveItem(counter, { extra: { expectTotal: base * 1.15 } })).status).toBe(200);
  });

  it("a price fix uses the percent the item was saved with", async () => {
    const id = (await mustSave(manager, { payer: "RECEIVER" })).id;
    await setTax({ ...ON, vatPercent: 5 });
    const s = await shipment(id);
    const big = (await call(manager, "GET", `/prices/route-prices?from=${s.fromCityId}&to=${s.toCityId}`)).data;
    const small = await category("Small box");
    const other = big.categories.find(
      (c: { id: string; mode: string }) => c.id !== small.id && c.mode !== "KG" && big.prices[c.id]?.ETB,
    );
    const price = Number(big.prices[other.id].ETB);
    const box = s.boxes[0];
    const r = await call(manager, "PATCH", `/shipments/${id}`, {
      boxes: [{ id: box.id, description: box.description, declaredValue: 100, photoUrl: null, categoryId: other.id }],
    });
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    const after = await shipment(id);
    expect(after.vatPercent).toBe(15);
    expect(after.vat).toBeCloseTo(price * 0.15, 2);
    expect(after.total).toBeCloseTo(price * 1.15, 2);
    await setTax(ON);
  });
});

describe("VAT in the rest of the system", () => {
  beforeAll(async () => {
    await setTax(ON);
  });

  it("a receiver in another country pays the VAT of the sending country, in the money of the pickup country", async () => {
    const usd = await saveItem(counter, { to: "Mogadishu KM4", payer: "RECEIVER", extra: { currency: "USD" } });
    expect(usd.status, JSON.stringify(usd.data)).toBe(200);
    const s = await shipment(usd.data.shipment.id);
    expect(s).toMatchObject({ currency: "USD", vatPercent: 15, tin: ON.tin });
    expect(s.total).toBeCloseTo(s.subtotal * 1.15, 1);
    // Sent from a country without VAT: no VAT, also when it goes to Ethiopia.
    const m = await login(PHONES.mogadishuCounter);
    const back = await saveItem(m, {
      to: "Bole",
      payer: "RECEIVER",
      extra: {
        sender: { phone: "+252612345678", name: "Test Sender" },
        receiver: { phone: "0911777888", name: "Test Receiver" },
      },
    });
    expect(back.status, JSON.stringify(back.data)).toBe(200);
    expect(await shipment(back.data.shipment.id)).toMatchObject({ vat: 0, vatPercent: 0, tin: null, vatNo: null });
  });

  it("pick up: the receiver pays the price with VAT, and then the item is paid", async () => {
    const s = await readyItem({ payer: "RECEIVER" });
    const w = await login(PHONES.direCounter);
    const { total, vat } = await shipment(s.id);
    expect(vat).toBeGreaterThan(0);
    const cash = (await payType("Cash")).id;
    const give = (expectDue: number) =>
      call(w, "POST", `/shipments/${s.id}/pickup`, {
        idChecked: true,
        who: "receiver",
        expectDue,
        payment: { paymentTypeId: cash },
      });
    expect((await give(total - vat)).status).toBe(409); // the price without VAT is not enough
    const r = await give(total);
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect(await shipment(s.id)).toMatchObject({ status: "PICKED_UP", paid: true, paidAmount: total });
  });

  it("a free item has no VAT", async () => {
    const price = (await shipment((await mustSave(manager)).id)).subtotal;
    const r = await saveItem(manager, { extra: { discount: price, discountReason: "Free this time" } });
    expect(await shipment(r.data.shipment.id)).toMatchObject({ total: 0, vat: 0, paid: true });
  });

  it("VAT switched on and off while 20 items are saved: every item is right", async () => {
    const saves = Array.from({ length: 20 }, () => mustSave(counter));
    for (const p of [7.5, 15, 0.01, 33.33]) await setTax({ ...ON, vatPercent: p });
    await setTax({ ...ON, vatOn: false });
    for (const { id } of await Promise.all(saves)) {
      const s = await shipment(id);
      expect(s.vat).toBeCloseTo(Math.round(s.subtotal * s.vatPercent) / 100, 1);
      expect(s.total).toBeCloseTo(s.subtotal + s.vat, 2);
      expect(s.paidAmount).toBe(s.total);
    }
    await setTax(ON);
  });
});

describe("report: VAT for each month", () => {
  it("adds new items, takes away money given back, and leaves out unpaid cancelled items", async () => {
    await setTax(ON);
    const bole = (await branch("Bole")).id;
    const start = await vatRow(bole);
    const paid = await shipment((await mustSave(counter)).id);
    const later = await mustSave(counter, { payer: "RECEIVER" });
    const both = await vatRow(bole);
    expect(both.items).toBe(start.items + 2);
    expect(both.vat).toBeCloseTo(start.vat + paid.vat * 2, 2);

    // Nobody paid it, and it is cancelled: it does not count.
    expect((await call(manager, "POST", `/shipments/${later.id}/cancel`, { reason: "Test cancel" })).status).toBe(200);
    expect((await vatRow(bole)).vat).toBeCloseTo(start.vat + paid.vat, 2);

    // Cancelled, but the money is still here: it counts until the money is given back.
    expect((await call(manager, "POST", `/shipments/${paid.id}/cancel`, { reason: "Test cancel" })).status).toBe(200);
    expect((await vatRow(bole)).vat).toBeCloseTo(start.vat + paid.vat, 2);
    const cash = await payType("Cash");
    const pay = await testDb.payment.findFirstOrThrow({ where: { shipmentId: paid.id } });
    const { id: _, ...copy } = pay;
    await testDb.payment.create({ data: { ...copy, paymentTypeId: cash.id, amount: -Number(pay.amount) } });
    expect((await vatRow(bole)).vat).toBeCloseTo(start.vat, 2);
  });

  it("strange dates give an answer at once (a day far away stopped the whole server before)", async () => {
    for (const q of ["from=2026-01-01&to=9999-12-31", "from=9999-12-01&to=9999-12-31", "from=2000-01-01&to=2000-01-02"])
      expect((await call(admin, "GET", `/reports/vat?${q}`)).status, q).toBe(200);
    expect((await call(admin, "GET", "/reports/vat?from=2026-02-30")).status).toBe(400);
  }, 10_000);

  it("a branch manager sees only the own branch, and Excel and PDF work", async () => {
    const bole = (await branch("Bole")).id;
    const piassa = (await branch("Piassa")).id;
    const mine = await call(manager, "GET", `/reports/vat?branchId=${piassa}`);
    expect(mine.data.branchName).toBe("Bole");
    for (const f of ["xlsx", "pdf"])
      expect((await call(admin, "GET", `/reports/vat?branchId=${bole}&format=${f}`)).status).toBe(200);
  });

  it("the profit report does not count VAT as income", async () => {
    const income = async () => {
      const r = await call(admin, "GET", "/reports/profit");
      return Number((r.data.rows as ReportRow[]).find((x) => x._total && x.currency === "ETB")?.income);
    };
    const before = await income();
    const s = await shipment((await mustSave(counter)).id);
    expect(await income()).toBeCloseTo(before + s.total - s.vat, 2);
  });
});
