// Role scenarios: each ready-made role does a normal day of its work, then tries things it may NOT do.
// One test per role. When a scenario breaks, a role cannot do its daily work any more.
import { describe, it, expect } from "vitest";
import { call, login, PHONES, mustSave, branch, payType, randomPhone, shipment, formData } from "./helpers";

const ok = (r: { status: number; data: unknown }, what: string) =>
  expect(r.status, `${what}: ${JSON.stringify(r.data).slice(0, 200)}`).toBe(200);
const no = (r: { status: number }, what: string) => expect([401, 403, 404], what).toContain(r.status);

describe("role scenarios", () => {
  it("super admin: sets up a country, city, branch, prices, a worker, and turns a feature off and on", async () => {
    const sa = await login(PHONES.superAdmin);
    const tag = Date.now().toString(36).toUpperCase().replace(/[0-9]/g, "Q");
    const country = await call(sa, "POST", "/countries", {
      code: `Y${tag.slice(-1)}`,
      name: `Land ${tag}`,
      phoneCode: "+253",
      phoneLength: 8,
      currencies: ["DJF"],
      timeZone: "Africa/Djibouti",
    });
    ok(country, "add country");
    const city = await call(sa, "POST", "/cities", {
      code: tag.slice(-3),
      name: `City ${tag}`,
      countryId: country.data.country.id,
    });
    ok(city, "add city");
    const br = await call(sa, "POST", "/branches", { name: `Branch ${tag}`, cityId: city.data.city.id });
    ok(br, "add branch");
    const cat = await call(sa, "POST", "/categories", { name: `Box ${tag}`, mode: "ITEM" });
    ok(cat, "add category");
    const bole = await branch("Bole");
    ok(
      await call(sa, "PUT", "/prices", {
        fromCityId: bole.cityId,
        toCityId: city.data.city.id,
        items: [{ categoryId: cat.data.category.id, currency: "ETB", amount: 500 }],
      }),
      "set price",
    );
    const roles = (await call(sa, "GET", "/roles")).data.roles as { id: string; key: string }[];
    const w = await call(sa, "POST", "/users", {
      name: "New Counter",
      phone: `77${String(Date.now()).slice(-6)}`,
      password: "demo1234",
      roleId: roles.find((r) => r.key === "counter_worker")!.id,
      branchId: br.data.branch.id,
    });
    ok(w, "add worker");
    ok(await call(sa, "POST", "/features", { key: "watchdog", enabled: false, confirm: true }), "feature off");
    no(await call(await login(PHONES.owner), "GET", "/watchdog"), "watchdog is off for the owner");
    ok(await call(sa, "POST", "/features", { key: "watchdog", enabled: true, confirm: true }), "feature on");
    for (const p of [
      "/activity",
      "/messages/stats",
      "/sessions/online",
      "/settings",
      "/settings/twilio",
      "/features/history",
    ])
      ok(await call(sa, "GET", p), p);
  });

  it("owner: runs the company, decides refunds and damage, sends supplies; cannot add countries or switch features", async () => {
    const o = await login(PHONES.owner);
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    for (const p of [
      "/dashboard",
      "/reports",
      "/reports/money",
      "/watchdog",
      "/activity",
      "/users",
      "/roles",
      "/settings",
    ])
      ok(await call(o, "GET", p), p);
    ok(await call(o, "GET", "/reports/money?format=xlsx"), "download report");
    // Refund: the manager cancels a paid item, the owner says yes, the money goes back.
    const s = await mustSave(c);
    ok(await call(m, "POST", `/shipments/${s.id}/cancel`, { reason: "customer changed mind" }), "cancel");
    const asks = (await call(o, "GET", "/requests")).data;
    const rq = JSON.stringify(asks).match(new RegExp(`"id":"([^"]+)"[^{}]*"shipmentId":"${s.id}"`));
    expect(rq, "refund question for the cancelled item").toBeTruthy();
    ok(await call(o, "POST", `/requests/${rq![1]}`, { answer: "YES" }), "say yes to the refund");
    const pays = (await shipment(s.id)).payments.map((p) => p.amount);
    expect(pays.reduce((a, b) => a + Number(b), 0)).toBe(0);
    // Supplies: send bags to Bole.
    const items = (await call(o, "GET", "/supplies/items")).data.items as { id: string; name: string }[];
    const bag = items.find((i) => i.name === "Big bag")!;
    const bole = await branch("Bole");
    ok(
      await call(o, "POST", "/supplies/sends", { branchId: bole.id, lines: [{ itemId: bag.id, qty: 5 }] }),
      "send supplies",
    );
    // Not for the owner:
    no(
      await call(o, "POST", "/countries", {
        code: "QX",
        name: "No land",
        phoneCode: "+999",
        phoneLength: 9,
        currencies: ["QXX"],
        timeZone: "Africa/Addis_Ababa",
      }),
      "owner adds a country",
    );
    no(
      await call(o, "POST", "/features", { key: "watchdog", enabled: false, confirm: true }),
      "owner switches a feature",
    );
    no(await call(o, "GET", "/trips"), "owner opens driver trips");
  });

  it("branch manager: makes a batch, picks the driver, gives it to the airline, checks money; only for the own branch", async () => {
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const dire = await branch("Dire Dawa Center");
    const piassa = await branch("Piassa");
    const s = await mustSave(c);
    const b = await call(m, "POST", "/batches", { toCityId: dire.cityId, flightNumber: "ET 310", shipmentIds: [s.id] });
    ok(b, "make batch");
    const driver = (await call(await login(PHONES.boleDriver), "GET", "/auth/me")).data.user;
    ok(
      await call(m, "POST", `/batches/${b.data.batch.id}/driver`, { side: "OUT", driverId: driver.id }),
      "pick driver",
    );
    ok(
      await call(m, "PATCH", `/batches/${b.data.batch.id}`, { airlineCost: 900, costCurrency: "ETB" }),
      "airline cost",
    );
    ok(await call(m, "POST", `/batches/${b.data.batch.id}/status`, { to: "AT_AIRPORT" }), "given to the airline");
    expect((await shipment(s.id)).status).toBe("AT_AIRPORT");
    const mc = await call(m, "GET", "/money-check");
    ok(mc, "money check");
    expect(mc.data.branch.name).toBe("Bole");
    ok(await call(m, "GET", "/reports/money"), "branch report");
    no(await call(m, "GET", "/reports/money?format=xlsx"), "manager downloads a report");
    // Not for the manager:
    const other = await mustSave(await login(PHONES.piassaCounter));
    no(await call(m, "POST", `/shipments/${other.id}/cancel`, { reason: "not mine" }), "cancel another branch's item");
    no(await call(m, "GET", `/shipments/${other.id}`), "open another branch's item");
    no(await call(m, "PUT", "/prices", { fromCityId: piassa.cityId, toCityId: dire.cityId, items: [] }), "prices");
    no(
      await call(m, "POST", "/users", { name: "X", phone: randomPhone(), password: "demo1234", roleId: "x" }),
      "add worker",
    );
    no(await call(m, "GET", "/settings"), "settings");
  });

  it("counter worker: saves, changes, takes payment, scans in, hands out; cannot cancel or make batches", async () => {
    const c = await login(PHONES.boleCounter);
    const dc = await login(PHONES.direCounter);
    const cash = await payType("Cash");
    const s = await mustSave(c, { payer: "RECEIVER", boxes: 2 });
    ok(
      await call(c, "PATCH", `/shipments/${s.id}`, { receiver: { phone: randomPhone(), name: "New Receiver" } }),
      "change receiver",
    );
    const sh = await shipment(s.id);
    ok(await call(c, "POST", `/messages/${sh.messages[0].id}/resend`, {}), "send the message again");
    ok(await call(c, "GET", "/customers"), "customers");
    // The manager sends it; the Dire Dawa counter scans both boxes in and hands it out.
    const m = await login(PHONES.boleManager);
    const dire = await branch("Dire Dawa Center");
    const b = await call(m, "POST", "/batches", { toCityId: dire.cityId, flightNumber: "ET 311", shipmentIds: [s.id] });
    ok(await call(m, "POST", `/batches/${b.data.batch.id}/status`, { to: "AT_AIRPORT" }), "given to the airline");
    for (const box of [1, 2])
      ok(await call(dc, "POST", "/scan", { text: `${s.code}-${box}`, step: "BRANCH_IN" }), "scan in");
    expect((await shipment(s.id)).status).toBe("READY");
    ok(await call(dc, "GET", "/pickup"), "pick up list");
    ok(
      await call(dc, "POST", `/shipments/${s.id}/pickup`, {
        idChecked: true,
        who: "receiver",
        payment: { paymentTypeId: cash.id },
      }),
      "hand out and take the money",
    );
    expect((await shipment(s.id)).status).toBe("PICKED_UP");
    // Not for the counter worker:
    const s2 = await mustSave(c);
    no(await call(c, "POST", `/shipments/${s2.id}/cancel`, { reason: "try it" }), "cancel");
    no(
      await call(c, "POST", "/batches", { toCityId: dire.cityId, flightNumber: "ET1", shipmentIds: [s2.id] }),
      "batch",
    );
    no(await call(c, "GET", "/money-check"), "money check");
    no(await call(c, "GET", "/reports"), "reports");
    no(await call(c, "GET", "/users"), "workers");
    no(await call(c, "POST", "/requests", { type: "REFUND", shipmentId: s2.id, reason: "try it" }), "ask refund");
  });

  it("driver: types the waybill, gives boxes to the airline, collects on the other side; sees no money or customers", async () => {
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const out = await login(PHONES.boleDriver);
    const inn = await login(PHONES.direDriver);
    const dm = await login(PHONES.direManager);
    const dire = await branch("Dire Dawa Center");
    const s = await mustSave(c);
    const b = (
      await call(m, "POST", "/batches", { toCityId: dire.cityId, flightNumber: "ET 312", shipmentIds: [s.id] })
    ).data.batch;
    const me = (u: string) => call(u, "GET", "/auth/me").then((r) => r.data.user.id as string);
    ok(await call(m, "POST", `/batches/${b.id}/driver`, { side: "OUT", driverId: await me(out) }), "pick driver out");
    ok(await call(dm, "POST", `/batches/${b.id}/driver`, { side: "IN", driverId: await me(inn) }), "pick driver in");
    const trips = await call(out, "GET", "/trips");
    ok(trips, "my trips");
    expect(JSON.stringify(trips.data)).toContain(b.code);
    ok(await call(out, "POST", `/trips/${b.id}/waybill`, { awbNumber: "071-12345675" }), "waybill");
    const given = await call(out, "POST", "/scan", { text: `${s.code}-1`, step: "AIRPORT_OUT" });
    ok(given, "give to the airline");
    expect(given.data.batchAtAirport).toBe(true);
    ok(await call(inn, "POST", "/scan", { text: `${s.code}-1`, step: "AIRPORT_IN" }), "collect at the airport");
    expect((await shipment(s.id)).status).toBe("ARRIVED");
    // Not for the driver:
    no(await call(inn, "POST", "/scan", { text: `${s.code}-1`, step: "BRANCH_IN" }), "scan in at the branch");
    for (const p of ["/shipments", "/customers", "/money-check", "/reports", "/batches", "/pickup", "/users"])
      no(await call(out, "GET", p), `driver opens ${p}`);
    no(await call(out, "GET", "/shipments/form-data"), "driver saves items");
    expect((await formData()).branches.length).toBeGreaterThan(0);
  });
});
