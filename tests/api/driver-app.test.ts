// The server part of the driver app (27 Dec 2026, see docs/DECISIONS.md): login without auto logout, the list of boxes,
// two more scans, scans made without internet, reports of the driver, and alerts for one driver.
import { randomUUID } from "crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PHONES, PASSWORD, branch, call, login, loginWithCode, mustSave, scanIn, shipment } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

let out = ""; // the driver in Addis Ababa
let inn = ""; // the driver in Dire Dawa
beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
  out = await login(PHONES.boleDriver);
  inn = await login(PHONES.direDriver);
  // Another test may have turned Drivers off and on again. The app switch then stays off.
  await call(await login(PHONES.superAdmin), "POST", "/features", { key: "driver_app", enabled: true, confirm: true });
});
afterAll(stopFakeTwilio);

const userId = async (phone: string) => (await testDb.user.findUniqueOrThrow({ where: { phone } })).id;
/** Saved at Bole, in a batch to Dire Dawa, with both drivers. */
async function trip(boxes = 2, items = 1) {
  const c = await login(PHONES.boleCounter);
  const list = [];
  for (let i = 0; i < items; i++) list.push(await mustSave(c, { boxes }));
  const b = await call(await login(PHONES.boleManager), "POST", "/batches", {
    toCityId: (await branch("Dire Dawa Center")).cityId,
    flightNumber: "ET100",
    shipmentIds: list.map((s) => s.id),
    driverOutId: await userId(PHONES.boleDriver),
  });
  expect(b.status).toBe(200);
  await testDb.batch.update({ where: { id: b.data.batch.id }, data: { driverInId: await userId(PHONES.direDriver) } });
  return { ...list[0], items: list, batchId: b.data.batch.id as string, batch: b.data.batch.code as string };
}
const scan = (token: string, text: string, step: string) => call(token, "POST", "/scan", { text, step });
const box = (id: string, number: number) =>
  testDb.box.findUniqueOrThrow({ where: { shipmentId_number: { shipmentId: id, number } } });
const alerts = async (token: string, code: string) =>
  ((await call(token, "GET", "/alerts")).data.alerts as { title: string; body: string; type: string }[]).filter((a) =>
    a.title.includes(code),
  );
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
async function withSwitch(key: string, work: () => Promise<void>) {
  const sa = await login(PHONES.superAdmin);
  const before = (await call(sa, "GET", "/features")).data.features as { key: string; enabled: boolean }[];
  expect((await call(sa, "POST", "/features", { key, enabled: false, confirm: true })).status).toBe(200);
  try {
    await work();
  } finally {
    for (const f of before.filter((x) => x.enabled)) {
      const now = (await call(sa, "GET", "/features")).data.features as { key: string; enabled: boolean }[];
      if (!now.find((x) => x.key === f.key)?.enabled)
        await call(sa, "POST", "/features", { key: f.key, enabled: true, confirm: true });
    }
  }
}

describe("login of the app", () => {
  it("has no auto logout, but the website login has", async () => {
    const id = await userId(PHONES.boleDriver);
    const r = await call(null, "POST", "/auth/login", { phone: PHONES.boleDriver, password: PASSWORD, app: "driver" });
    expect(r.status).toBe(200);
    const web = await call(null, "POST", "/auth/login", { phone: PHONES.boleDriver, password: PASSWORD });
    const [s1, s2] = await testDb.session.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 2 });
    expect([s1.app, s2.app]).toEqual([false, true]);
    await testDb.session.updateMany({
      where: { id: { in: [s1.id, s2.id] } },
      data: { lastSeenAt: new Date(Date.now() - 5 * 36e5) },
    });
    expect((await call(r.data.token, "GET", "/auth/me")).data.user.app).toBe(true);
    expect((await call(web.data.token, "GET", "/auth/me")).status).toBe(401);
    // 30 days is the end, also for the app.
    await testDb.session.update({ where: { id: s2.id }, data: { createdAt: new Date(Date.now() - 31 * 864e5) } });
    await new Promise((x) => setTimeout(x, 4500)); // the server keeps a login in its memory for 4 seconds
    expect((await call(r.data.token, "GET", "/auth/me")).status).toBe(401);
  });

  it("is only for drivers", async () => {
    const body = { phone: PHONES.boleCounter, password: PASSWORD, app: "driver" };
    const r = await call(null, "POST", "/auth/login", body);
    expect(r.status).toBe(403);
    expect(r.data.error).toContain("only for drivers");
  });

  it("stops while the switch is off, and the website still works for the driver", async () => {
    const body = { phone: PHONES.boleDriver, password: PASSWORD, app: "driver" };
    const { token } = (await call(null, "POST", "/auth/login", body)).data;
    await withSwitch("driver_app", async () => {
      expect((await call(token, "GET", "/trips")).status).toBe(403);
      const me = await call(token, "GET", "/auth/me");
      expect(me.data.features.driver_app).toBe(false);
      expect((await call(out, "GET", "/trips")).status).toBe(200);
      expect((await call(null, "POST", "/auth/login", body)).status).toBe(403);
    });
    expect((await call(token, "GET", "/trips")).status).toBe(200);
  });
});

describe("scans of the driver", () => {
  it("full trip: taken, airline, collected, given. Only the branch makes it ready", async () => {
    const s = await trip(2);
    for (const n of [1, 2]) expect((await scan(out, `${s.code}-${n}`, "BRANCH_OUT")).status).toBe(200);
    expect((await shipment(s.id)).status).toBe("IN_BATCH");
    const r = await scan(out, `${s.code}-1`, "BRANCH_OUT");
    expect(r.data).toMatchObject({ already: true, progress: { done: 2, total: 2 } });
    for (const n of [1, 2]) await scan(out, `${s.code}-${n}`, "AIRPORT_OUT");
    expect((await shipment(s.id)).status).toBe("AT_AIRPORT");
    for (const n of [1, 2]) expect((await scan(inn, `${s.code}-${n}`, "AIRPORT_IN")).status).toBe(200);
    const list = (await call(inn, "GET", "/trips?boxes=1")).data.trips.find(
      (t: { code: string }) => t.code === s.batch,
    );
    expect(list.boxList).toHaveLength(2);
    expect(list.boxList[0]).toMatchObject({ taken: true, out: true, airport: true, given: false, lost: false });
    expect(list.stops[0].phone).toBeTruthy();
    for (const n of [1, 2]) expect((await scan(inn, `${s.code}-${n}`, "BRANCH_GIVEN")).status).toBe(200);
    expect((await shipment(s.id)).status).toBe("ARRIVED");
    await scanIn(s.code, 2);
    expect((await shipment(s.id)).status).toBe("READY");
    const web = (await call(inn, "GET", "/trips")).data.trips.find((t: { code: string }) => t.code === s.batch);
    expect(web.boxList).toBeUndefined();
  });

  it("only the driver of this trip, not another driver and not a branch worker", async () => {
    const s = await trip(1);
    expect((await scan(inn, `${s.code}-1`, "BRANCH_OUT")).status).toBe(403);
    expect((await scan(await login(PHONES.boleCounter), `${s.code}-1`, "BRANCH_OUT")).status).toBe(403);
    expect((await scan(inn, `${s.code}-1`, "BRANCH_GIVEN")).status).toBe(400); // it did not leave yet
    expect((await box(s.id, 1)).takenAt).toBeNull();
  });

  it("given to the branch counts also after the receiver took it", async () => {
    const s = await trip(1);
    await scan(out, `${s.code}-1`, "AIRPORT_OUT");
    await scanIn(s.code, 1);
    const p = await call(await login(PHONES.direCounter), "POST", `/shipments/${s.id}/pickup`, {
      idChecked: true,
      who: "receiver",
    });
    expect(p.status).toBe(200);
    expect((await scan(inn, `${s.code}-1`, "BRANCH_GIVEN")).data.already).toBe(false);
    expect((await scan(inn, `${s.code}-1`, "AIRPORT_IN")).data.already).toBe(true);
    expect((await shipment(s.id)).status).toBe("PICKED_UP");
  });

  it("a driver cannot scan while Drivers is off", async () => {
    const s = await trip(1);
    await withSwitch("drivers", async () => {
      expect((await scan(out, `${s.code}-1`, "AIRPORT_OUT")).status).toBe(403);
    });
    expect((await scan(out, `${s.code}-1`, "AIRPORT_OUT")).status).toBe(200);
  });
});

describe("scans made without internet", () => {
  it("keep their time, in the right order; a bad one does not stop the others; again is safe", async () => {
    const s = await trip(1);
    await testDb.batch.update({ where: { id: s.batchId }, data: { createdAt: new Date(Date.now() - 864e5) } });
    // The clock of this phone is 1 hour ahead.
    const ahead = (min: number) => new Date(Date.now() - min * 60_000 + 36e5).toISOString();
    const body = {
      phoneTime: ahead(0),
      scans: [
        { id: "b", text: `${s.code}-1`, step: "AIRPORT_OUT", at: ahead(60) },
        { id: "x", text: "ZZZ-99999-1", step: "AIRPORT_OUT", at: ahead(90) },
        { id: "a", text: `${s.code}-1`, step: "BRANCH_OUT", at: ahead(120) },
      ],
    };
    const r = await call(out, "POST", "/scan/many", body);
    expect(r.status).toBe(200);
    expect(r.data.answers.map((x: { id: string }) => x.id)).toEqual(["a", "x", "b"]);
    expect(r.data.answers[1]).toMatchObject({ ok: false, retry: false });
    const b = await box(s.id, 1);
    expect(Math.abs(b.takenAt!.getTime() - (Date.now() - 120 * 60_000))).toBeLessThan(60_000);
    expect(Math.abs(b.airportOutAt!.getTime() - (Date.now() - 60 * 60_000))).toBeLessThan(60_000);
    const saved = await testDb.scan.findMany({ where: { shipmentId: s.id } });
    expect(saved.every((x) => x.savedAt && x.at < x.savedAt)).toBe(true);
    expect((await testDb.batch.findUniqueOrThrow({ where: { id: s.batchId } })).status).toBe("AT_AIRPORT");
    const again = await call(out, "POST", "/scan/many", body);
    expect(again.data.answers.filter((x: { already?: boolean }) => x.already)).toHaveLength(2);
    expect(await testDb.scan.count({ where: { shipmentId: s.id } })).toBe(2);
  });

  it("a scan made just now is a normal scan, not one from before", async () => {
    const s = await trip(1);
    const r = await call(out, "POST", "/scan/many", {
      phoneTime: ago(0),
      scans: [{ id: "1", text: `${s.code}-1`, step: "BRANCH_OUT", at: ago(0) }],
    });
    expect(r.data.answers[0]).toMatchObject({ ok: true, already: false });
    expect((await testDb.scan.findFirstOrThrow({ where: { shipmentId: s.id } })).savedAt).toBeNull();
    const log = await testDb.activityLog.findFirstOrThrow({ where: { entityId: s.id, action: "scan.branch_out" } });
    expect(log.summary).not.toContain("without internet");
  });

  it("a time before the batch, or in the future, is put right", async () => {
    const s = await trip(2);
    await call(out, "POST", "/scan/many", {
      phoneTime: ago(0),
      scans: [
        { id: "1", text: `${s.code}-1`, step: "BRANCH_OUT", at: ago(60 * 24 * 400) },
        { id: "2", text: `${s.code}-2`, step: "BRANCH_OUT", at: ago(-600) },
      ],
    });
    const { createdAt } = await testDb.batch.findUniqueOrThrow({ where: { id: s.batchId } });
    expect((await box(s.id, 1)).takenAt).toEqual(createdAt);
    expect((await box(s.id, 2)).takenAt!.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
  });
});

describe("alerts for the driver", () => {
  it("new, changed and cancelled trips, only for this driver", async () => {
    const s = await trip(1, 2);
    const m = await login(PHONES.boleManager);
    expect((await alerts(out, s.batch)).map((a) => a.title)).toEqual([`New trip: ${s.batch}`]);
    expect(await alerts(inn, s.batch)).toEqual([]); // it did not leave yet
    for (const t of [m, await login(PHONES.superAdmin)])
      expect((await alerts(t, s.batch)).filter((a) => a.type === "trip")).toEqual([]);

    await scan(out, `${s.code}-1`, "BRANCH_OUT");
    await call(m, "POST", `/batches/${s.batchId}/items`, { remove: [s.id] });
    const [changed] = await alerts(out, s.batch);
    expect(changed).toMatchObject({ title: `Your trip changed: ${s.batch}` });
    expect(changed.body).toContain(s.code);
    expect((await box(s.id, 1)).takenAt).toBeNull();

    await call(m, "PATCH", `/batches/${s.batchId}`, { flightNumber: "ET222" });
    expect((await alerts(out, s.batch))[0].body).toContain("ET222");

    await call(m, "POST", `/batches/${s.batchId}/driver`, { side: "OUT", driverId: null });
    expect((await alerts(out, s.batch))[0].title).toBe(`Trip cancelled: ${s.batch}`);

    await call(m, "POST", `/batches/${s.batchId}/status`, { to: "AT_AIRPORT" });
    expect((await alerts(inn, s.batch)).map((a) => a.title)).toEqual([`New trip: ${s.batch}`]);
  });

  it("a cancelled item: do not take it", async () => {
    const s = await trip(1, 2);
    const m = await login(PHONES.boleManager);
    expect((await call(m, "POST", `/shipments/${s.id}/cancel`, { reason: "Customer asked" })).status).toBe(200);
    expect((await alerts(out, s.batch))[0].body).toContain(`Do not take: ${s.code}`);
  });
});

describe("flight number from the driver", () => {
  const waybill = (token: string, id: string, body: object) => call(token, "POST", `/trips/${id}/waybill`, body);
  const flightOf = async (id: string) => (await testDb.batch.findUniqueOrThrow({ where: { id } })).flightNumber;

  it("writes a missing number, alone or with the waybill; empty changes nothing", async () => {
    const s = await trip(1);
    await testDb.batch.update({ where: { id: s.batchId }, data: { flightNumber: "" } });
    expect((await waybill(out, s.batchId, {})).status).toBe(400);
    expect((await waybill(out, s.batchId, { flightNumber: " et 108 " })).status).toBe(200);
    expect(await flightOf(s.batchId)).toBe("ET 108");
    expect((await waybill(out, s.batchId, { awbNumber: "071-12345675", flightNumber: "" })).status).toBe(200);
    expect(await testDb.batch.findUniqueOrThrow({ where: { id: s.batchId } })).toMatchObject({
      flightNumber: "ET 108",
      awbNumber: "071-12345675",
    });
    // Nobody typed another number before, so no alert.
    expect(await alerts(await login(PHONES.boleManager), s.batch)).toHaveLength(0);
  });

  it("corrects a number: both branches see it, the manager and the next driver are told", async () => {
    const s = await trip(1);
    await scan(out, `${s.code}-1`, "AIRPORT_OUT"); // the batch is at the airport now
    expect((await waybill(out, s.batchId, { flightNumber: "ET999" })).status).toBe(200);
    const m = await login(PHONES.boleManager);
    for (const t of [m, await login(PHONES.direManager)])
      expect((await call(t, "GET", `/batches/${s.batchId}`)).data.batch.flightNumber).toBe("ET999");
    const [told] = await alerts(m, s.batch);
    expect(told.body).toContain("flight ET999, not ET100");
    expect((await alerts(inn, s.batch))[0]).toMatchObject({ title: `Your trip changed: ${s.batch}` });
    const log = await testDb.activityLog.findFirstOrThrow({
      where: { entityId: s.batchId, action: "batch.waybill" },
      orderBy: { at: "desc" },
    });
    expect(log.summary).toContain("flight ET999 (before: ET100)");
  });

  it("not for another driver, and not after the boxes arrived", async () => {
    const s = await trip(2);
    expect((await waybill(inn, s.batchId, { flightNumber: "ET1" })).status).toBe(403);
    await scan(out, `${s.code}-1`, "AIRPORT_OUT");
    await scan(out, `${s.code}-2`, "AIRPORT_OUT");
    await scan(inn, `${s.code}-1`, "AIRPORT_IN");
    expect((await waybill(out, s.batchId, { flightNumber: "ET1" })).status).toBe(400);
    expect(await flightOf(s.batchId)).toBe("ET100");
  });
});

describe("reports of the driver", () => {
  const report = (token: string, id: string, body: object, key: string = randomUUID()) =>
    call(token, "POST", `/trips/${id}/report`, body, { "x-form-key": key });

  it("a lost box goes to the pickup branch, and the box is not marked as lost", async () => {
    const s = await trip(2);
    await scan(out, `${s.code}-1`, "AIRPORT_OUT");
    await scan(out, `${s.code}-2`, "AIRPORT_OUT");
    const body = { kind: "LOST", box: `${s.code}-2`, note: "Not at the cargo office" };
    const key = randomUUID();
    expect((await report(inn, s.batchId, body, key)).status).toBe(200);
    expect((await report(inn, s.batchId, body, key)).status).toBe(200); // sent again: saved once
    expect(await testDb.driverReport.count({ where: { batchId: s.batchId } })).toBe(1);
    expect((await box(s.id, 2)).lostAt).toBeNull();
    const w = await login(PHONES.direCounter);
    expect(await alerts(w, `${s.code}-2`)).toHaveLength(1);
    const page = await call(w, "GET", `/batches/${s.batchId}`);
    expect(page.data.reports).toMatchObject([{ kind: "LOST", boxCode: `${s.code}-2` }]);
  });

  it("a late trip to the airport goes to the sending branch", async () => {
    const s = await trip(1);
    expect((await report(out, s.batchId, { kind: "LATE", note: "The road is closed" })).status).toBe(200);
    expect(await alerts(await login(PHONES.boleManager), s.batch)).toHaveLength(1);
    expect(await alerts(await login(PHONES.direCounter), s.batch)).toHaveLength(0);
  });

  it("refuses another driver, a box of another trip and a bad photo", async () => {
    const s = await trip(1);
    const other = await trip(1);
    expect((await report(inn, s.batchId, { kind: "LATE", note: "Late" })).status).toBe(403);
    expect((await report(out, s.batchId, { kind: "LOST", box: `${other.code}-1`, note: "Lost" })).status).toBe(400);
    const photos = ["https://evil.example/x.jpg"];
    expect((await report(out, s.batchId, { kind: "LATE", note: "Late", photos })).status).toBe(400);
  });
});

it("a super admin in the app keeps the auto logout", async () => {
  const r = await loginWithCode(PHONES.superAdmin);
  expect(r.status).toBe(200);
  const { id } = await testDb.session.findFirstOrThrow({
    where: { userId: await userId(PHONES.superAdmin) },
    orderBy: { createdAt: "desc" },
  });
  await testDb.session.update({
    where: { id },
    data: { app: true, lastSeenAt: new Date(Date.now() - 5 * 36e5) },
  });
  await new Promise((x) => setTimeout(x, 4500));
  expect((await call(r.data.token, "GET", "/auth/me")).status).toBe(401);
});
