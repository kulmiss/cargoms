// Damage reports: a worker reports damaged boxes with photos, the owner decides.
// Who can do what, branch walls, the rules (photos, boxes, before pick up), one answer only,
// alerts, the list filters, the report and the feature switch.
import { describe, it, expect, beforeAll } from "vitest";
import { BASE, call, login, PHONES, mustSave, readyItem, branch } from "./helpers";
import type { Activity, Alert, DamageReport, ReportRow, ReportType, ShipmentBox, Trip } from "./types";

// A tiny real PNG (1x1 pixel)
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function upload(token: string, folder = "damage") {
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(PNG)], { type: "image/png" }), "x.png");
  const res = await fetch(`${BASE}/api/v1/uploads?folder=${folder}`, {
    method: "POST",
    body: form,
    headers: { authorization: `Bearer ${token}` },
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

let owner: string, sa: string, boleM: string, boleC: string, piassaC: string, direC: string, driver: string;
let photo: string;
const report = (t: string, body: Record<string, unknown>) => call(t, "POST", "/damage", body);

beforeAll(async () => {
  [owner, sa, boleM, boleC, piassaC, direC, driver] = await Promise.all(
    [
      PHONES.owner,
      PHONES.superAdmin,
      PHONES.boleManager,
      PHONES.boleCounter,
      PHONES.piassaCounter,
      PHONES.direCounter,
      PHONES.boleDriver,
    ].map((p) => login(p)),
  );
  await call(sa, "POST", "/features", { key: "damage", enabled: true, confirm: true });
  const up = await upload(boleC);
  expect(up.status, JSON.stringify(up.data)).toBe(200);
  photo = up.data.url;
  expect(photo).toMatch(/^\/api\/v1\/files\/damage\//);
});

describe("Damage: reporting", () => {
  it("a counter worker reports one box with a photo; the owner gets an alert", async () => {
    const s = await mustSave(boleC, { boxes: 3 });
    const r = await report(boleC, { shipmentId: s.id, boxNumbers: [2], note: "Box is wet", photos: [photo] });
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect(r.data.report.status).toBe("WAITING");
    expect(r.data.report.step).toBe("SAVED");
    expect(r.data.report.boxNumbers).toEqual([2]);
    const sh = (await call(boleC, "GET", `/shipments/${s.id}`)).data.shipment;
    expect(sh.damages).toHaveLength(1);
    expect(sh.status).toBe("SAVED"); // the item is not stopped
    const al = (await call(owner, "GET", "/alerts")).data.alerts;
    expect(al.some((a: Alert) => a.title === `Damage reported: ${s.code}`)).toBe(true);
    // A branch worker does not get the owner's alert.
    const mine = (await call(boleC, "GET", "/alerts")).data.alerts;
    expect(mine.some((a: Alert) => a.title === `Damage reported: ${s.code}`)).toBe(false);
  });

  it("many boxes in one report, the same box twice counts once", async () => {
    const s = await mustSave(boleM, { boxes: 3 });
    const r = await report(boleM, {
      shipmentId: s.id,
      boxNumbers: [3, 1, 3],
      note: "Both boxes open",
      photos: [photo, photo],
    });
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect(r.data.report.boxNumbers).toEqual([1, 3]);
  });

  it("needs a box, a text and 1 to 4 photos", async () => {
    const s = await mustSave(boleC, { boxes: 2 });
    const base = { shipmentId: s.id, boxNumbers: [1], note: "Broken glass", photos: [photo] };
    expect((await report(boleC, { ...base, photos: [] })).data.error).toMatch(/at least 1 photo/);
    expect((await report(boleC, { ...base, photos: [photo, photo, photo, photo, photo] })).data.error).toMatch(
      /4 photos/,
    );
    expect((await report(boleC, { ...base, boxNumbers: [] })).data.error).toMatch(/choose the damaged box/);
    expect((await report(boleC, { ...base, note: " " })).data.error).toMatch(/write what is damaged/);
    expect((await report(boleC, { ...base, boxNumbers: [5] })).data.error).toMatch(/not in the shipment/);
    // Photos must be our own uploaded files.
    for (const bad of ["https://evil.example/x.png", "/api/v1/files/damage/../proof/x.png", "javascript:alert(1)"]) {
      const r = await report(boleC, { ...base, photos: [bad] });
      expect(r.status, bad).toBe(400);
    }
  });

  it("works up to pick up (at the pickup branch too), not after", async () => {
    const s = await readyItem({ boxes: 1 });
    const r = await report(direC, {
      shipmentId: s.id,
      boxNumbers: [1],
      note: "Receiver says it is broken",
      photos: [photo],
    });
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect(r.data.report.step).toBe("READY");
    expect(r.data.report.branchId).toBe((await branch("Dire Dawa Center")).id);
    // The item can still be picked up.
    expect((await call(direC, "POST", `/shipments/${s.id}/pickup`, { idChecked: true, who: "receiver" })).status).toBe(
      200,
    );
    const late = await report(direC, { shipmentId: s.id, boxNumbers: [1], note: "After pick up", photos: [photo] });
    expect(late.status).toBe(400);
    expect(late.data.error).toMatch(/only before pick up/);
  });

  it("not for cancelled items", async () => {
    const s = await mustSave(boleM, { payer: "RECEIVER" });
    expect((await call(boleM, "POST", `/shipments/${s.id}/cancel`, { reason: "Customer changed mind" })).status).toBe(
      200,
    );
    expect((await report(boleM, { shipmentId: s.id, boxNumbers: [1], note: "Wet box", photos: [photo] })).status).toBe(
      400,
    );
  });
});

describe("Damage: who can do what", () => {
  it("a driver cannot report items outside their batches, or see the list", async () => {
    const s = await mustSave(boleC);
    expect((await report(driver, { shipmentId: s.id, boxNumbers: [1], note: "Wet box", photos: [photo] })).status).toBe(
      404,
    );
    expect((await call(driver, "GET", "/damage")).status).toBe(403);
  });

  it("a worker of another branch cannot report or see it", async () => {
    const s = await mustSave(boleC);
    const r = await report(piassaC, { shipmentId: s.id, boxNumbers: [1], note: "Wet box", photos: [photo] });
    expect(r.status).toBe(404);
    const mine = await report(boleC, { shipmentId: s.id, boxNumbers: [1], note: "Wet box", photos: [photo] });
    expect(mine.status).toBe(200);
    const list = (await call(piassaC, "GET", `/damage?q=${s.code}`)).data.reports;
    expect(list).toHaveLength(0);
    // The pickup branch (Dire Dawa) sees reports on items coming to it.
    const dire = (await call(direC, "GET", `/damage?q=${s.code}`)).data.reports;
    expect(dire).toHaveLength(1);
  });

  it("only the owner decides; branch workers cannot", async () => {
    const s = await mustSave(boleC);
    const r = (await report(boleC, { shipmentId: s.id, boxNumbers: [1], note: "Wet box", photos: [photo] })).data
      .report;
    for (const t of [boleC, boleM, direC])
      expect((await call(t, "POST", `/damage/${r.id}`, { decision: "FIX" })).status).toBe(403);
    const list = await call(boleM, "GET", "/damage");
    expect(list.data.canDecide).toBe(false);
    expect((await call(owner, "GET", "/damage")).data.canDecide).toBe(true);
  });
});

describe("Damage: the owner decides", () => {
  it("pay the customer needs an amount; it is written down, not taken from the money check", async () => {
    const s = await mustSave(boleC);
    const before = (await call(owner, "GET", `/shipments/${s.id}`)).data.shipment;
    const r = (await report(boleC, { shipmentId: s.id, boxNumbers: [1], note: "Glass broken", photos: [photo] })).data
      .report;
    const no = await call(owner, "POST", `/damage/${r.id}`, { decision: "PAY" });
    expect(no.status).toBe(400);
    expect(no.data.error).toMatch(/how much money/);
    expect((await call(owner, "POST", `/damage/${r.id}`, { decision: "PAY", amount: -5 })).status).toBe(400);
    const ok = await call(owner, "POST", `/damage/${r.id}`, { decision: "PAY", amount: 250, note: "Sorry" });
    expect(ok.status, JSON.stringify(ok.data)).toBe(200);
    const after = (await call(owner, "GET", `/shipments/${s.id}`)).data.shipment;
    expect(after.payments.length).toBe(before.payments.length); // no money moved
    expect(after.paidAmount).toBe(before.paidAmount);
    const d = after.damages[0];
    expect(d).toMatchObject({ status: "DONE", decision: "PAY", amount: 250, currency: "ETB", answerNote: "Sorry" });
    // The branch is told.
    const al = (await call(boleC, "GET", "/alerts")).data.alerts;
    expect(al.some((a: Alert) => a.title === `Damage on ${s.code}: Pay the customer 250 ETB`)).toBe(true);
  });

  it("only one answer counts, even if pressed twice at the same time", async () => {
    const s = await mustSave(boleC);
    const r = (await report(boleC, { shipmentId: s.id, boxNumbers: [1], note: "Wet box", photos: [photo] })).data
      .report;
    const res = await Promise.all([
      call(owner, "POST", `/damage/${r.id}`, { decision: "FIX" }),
      call(owner, "POST", `/damage/${r.id}`, { decision: "NOTHING" }),
    ]);
    expect(res.map((x) => x.status).sort()).toEqual([200, 400]);
    expect((await call(owner, "POST", `/damage/${r.id}`, { decision: "FIX" })).data.error).toMatch(/already answered/);
    // FIX and NOTHING keep no amount.
    const d = (await call(owner, "GET", `/shipments/${s.id}`)).data.shipment.damages[0];
    expect(d.amount).toBeNull();
  });

  it("a wrong answer or a wrong id is refused", async () => {
    const s = await mustSave(boleC);
    const r = (await report(boleC, { shipmentId: s.id, boxNumbers: [1], note: "Wet box", photos: [photo] })).data
      .report;
    expect((await call(owner, "POST", `/damage/${r.id}`, { decision: "BURN" })).status).toBe(400);
    expect((await call(owner, "POST", "/damage/nope", { decision: "FIX" })).status).toBe(404);
  });
});

describe("Damage: list, filters and report", () => {
  it("filters by waiting, answer, branch and search; bad values are refused", async () => {
    const s = await mustSave(boleC);
    const r = (await report(boleC, { shipmentId: s.id, boxNumbers: [1], note: "Filter test box", photos: [photo] }))
      .data.report;
    const waiting = (await call(owner, "GET", `/damage?status=WAITING&q=${s.code}&page=1`)).data;
    expect(waiting.reports.map((x: DamageReport) => x.id)).toEqual([r.id]);
    expect(waiting.total).toBe(1);
    expect(waiting.waiting).toBeGreaterThan(0);
    await call(owner, "POST", `/damage/${r.id}`, { decision: "FIX" });
    expect((await call(owner, "GET", `/damage?status=WAITING&q=${s.code}`)).data.reports).toHaveLength(0);
    expect((await call(owner, "GET", `/damage?status=DONE&decision=FIX&q=${s.code}`)).data.reports).toHaveLength(1);
    expect((await call(owner, "GET", `/damage?decision=PAY&q=${s.code}`)).data.reports).toHaveLength(0);
    const bole = await branch("Bole");
    expect((await call(owner, "GET", `/damage?branchId=${bole.id}&q=filter test`)).data.reports.length).toBeGreaterThan(
      0,
    );
    expect((await call(owner, "GET", "/damage?status=BAD")).status).toBe(400);
    expect((await call(owner, "GET", "/damage?decision=BAD")).status).toBe(400);
    expect((await call(owner, "GET", "/damage?page=1&sort=hack")).status).toBe(400);
    for (const sort of ["code", "when", "answer"])
      expect((await call(owner, "GET", `/damage?page=1&sort=${sort}&order=asc`)).status).toBe(200);
  });

  it("the Damage report counts per branch", async () => {
    const types = (await call(owner, "GET", "/reports")).data.types.map((t: ReportType) => t.key);
    expect(types).toContain("damage");
    const rep = await call(owner, "GET", "/reports/damage");
    expect(rep.status, JSON.stringify(rep.data)).toBe(200);
    const row = rep.data.rows.find((x: ReportRow) => x.branch === "Bole");
    expect(row.reports).toBeGreaterThan(0);
    expect(row.boxes).toBeGreaterThanOrEqual(row.reports);
    expect(row.money).toMatch(/ETB/);
    const total = rep.data.rows.find((x: ReportRow) => x._total);
    expect(total.reports).toBe(
      rep.data.rows.filter((x: ReportRow) => !x._total).reduce((t: number, x: ReportRow) => t + Number(x.reports), 0),
    );
    for (const f of ["xlsx", "pdf"]) {
      const res = await fetch(`${BASE}/api/v1/reports/damage?format=${f}`, {
        headers: { authorization: `Bearer ${owner}` },
      });
      expect(res.status, f).toBe(200);
    }
  });

  it("the activity log keeps who reported and who answered", async () => {
    const s = await mustSave(boleC);
    const r = (await report(boleC, { shipmentId: s.id, boxNumbers: [1], note: "Log test", photos: [photo] })).data
      .report;
    await call(owner, "POST", `/damage/${r.id}`, { decision: "NOTHING" });
    const log = (await call(owner, "GET", `/activity?entityId=${s.id}`)).data.items.map((a: Activity) => a.action);
    expect(log).toEqual(expect.arrayContaining(["damage.report", "damage.answer"]));
  });
});

describe("Damage: feature switch", () => {
  it("turned off: no reports, no list, no report type", async () => {
    const s = await mustSave(boleC);
    expect((await call(sa, "POST", "/features", { key: "damage", enabled: false, confirm: true })).status).toBe(200);
    try {
      expect(
        (await report(boleC, { shipmentId: s.id, boxNumbers: [1], note: "Wet box", photos: [photo] })).status,
      ).toBe(403);
      expect((await call(owner, "GET", "/damage")).status).toBe(403);
      expect((await call(owner, "GET", "/reports")).data.types.map((t: ReportType) => t.key)).not.toContain("damage");
      expect((await call(owner, "GET", "/reports/damage")).status).toBe(403);
    } finally {
      await call(sa, "POST", "/features", { key: "damage", enabled: true, confirm: true });
    }
  });
});

describe("Damage: drivers (My trips and Scan)", () => {
  /** An item in a Bole batch to Dire Dawa, with the Bole driver taking it to the airport. */
  async function inDriverBatch(boxes = 2) {
    const m = await login(PHONES.boleManager);
    const dr = await login(PHONES.boleDriver);
    const me = (await call(dr, "GET", "/auth/me")).data.user;
    const s = await mustSave(boleC, { boxes });
    const b = await call(m, "POST", "/batches", {
      toCityId: (await branch("Dire Dawa Center")).cityId,
      flightNumber: "ET301",
      shipmentIds: [s.id],
    });
    expect(b.status, JSON.stringify(b.data)).toBe(200);
    expect((await call(m, "POST", `/batches/${b.data.batch.id}/driver`, { side: "OUT", driverId: me.id })).status).toBe(
      200,
    );
    return { s, batchId: b.data.batch.id as string };
  }

  it("a driver reports a damaged box of their own batch, without seeing what is inside", async () => {
    const { s, batchId } = await inDriverBatch(2);
    const up = await upload(driver);
    expect(up.status).toBe(200);
    // My trips lists the item codes of the batch.
    const trip = (await call(driver, "GET", "/trips")).data.trips.find((t: Trip) => t.batchId === batchId);
    expect(trip.codes).toContain(s.code);
    // A scanned box code finds the item; the box is known, what is inside is not shown.
    const item = await call(driver, "GET", `/damage/item?code=${s.code}-2`);
    expect(item.status, JSON.stringify(item.data)).toBe(200);
    expect(item.data.shipment).toMatchObject({ id: s.id, code: s.code, box: 2 });
    expect(item.data.shipment.boxes.map((b: ShipmentBox) => b.description)).toEqual(["", ""]);
    const r = await report(driver, {
      shipmentId: s.id,
      boxNumbers: [2],
      note: "Box fell from the truck",
      photos: [up.data.url],
    });
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect(r.data.report.reportedByName).toBeTruthy();
    // The owner sees it like any other report.
    expect((await call(owner, "GET", `/damage?q=${s.code}`)).data.reports).toHaveLength(1);
    // The driver still cannot open the shipment, the Damage list, or decide.
    expect((await call(driver, "GET", `/shipments/${s.id}`)).status).toBe(403);
    expect((await call(driver, "GET", "/damage")).status).toBe(403);
    expect((await call(driver, "POST", `/damage/${r.data.report.id}`, { decision: "FIX" })).status).toBe(403);
  });

  it("a driver cannot report items that are not in their batches", async () => {
    const s = await mustSave(boleC); // not in any batch
    expect((await call(driver, "GET", `/damage/item?code=${s.code}-1`)).status).toBe(404);
    expect((await report(driver, { shipmentId: s.id, boxNumbers: [1], note: "Wet box", photos: [photo] })).status).toBe(
      404,
    );
  });

  it("the driver who brings the batch from the airport (Dire Dawa) can report too", async () => {
    const { s, batchId } = await inDriverBatch(1);
    const dire = await login(PHONES.direDriver);
    const me = (await call(dire, "GET", "/auth/me")).data.user;
    const b = (await call(owner, "GET", `/batches/${batchId}`)).data.batch;
    expect(b.driverInId).toBe(me.id);
    expect((await call(dire, "GET", `/damage/item?code=${s.code}`)).status).toBe(200);
    expect(
      (await report(dire, { shipmentId: s.id, boxNumbers: [1], note: "Wet at the airport", photos: [photo] })).status,
    ).toBe(200);
  });

  it("drivers feature off: drivers cannot report", async () => {
    const { s } = await inDriverBatch(1);
    expect((await call(sa, "POST", "/features", { key: "drivers", enabled: false, confirm: true })).status).toBe(200);
    try {
      expect(
        (await report(driver, { shipmentId: s.id, boxNumbers: [1], note: "Wet box", photos: [photo] })).status,
      ).toBe(404);
    } finally {
      await call(sa, "POST", "/features", { key: "drivers", enabled: true, confirm: true });
    }
  });

  it("a worker finds an item by code too; a bad code gets a clear message", async () => {
    const s = await mustSave(boleC, { boxes: 1, box: { description: "Shoes" } });
    const r = await call(boleC, "GET", `/damage/item?code=${s.code}`);
    expect(r.data.shipment.boxes[0].description).toBe("Clothes - Shoes");
    expect((await call(piassaC, "GET", `/damage/item?code=${s.code}`)).status).toBe(404);
    expect((await call(boleC, "GET", "/damage/item?code=hello")).data.error).toMatch(/box code/);
  });
});
