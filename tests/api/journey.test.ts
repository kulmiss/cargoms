// Part A.1: the whole item journey.
// Counter saves -> batch -> airline -> arrive -> scan in -> READY -> pick up with code + ID check.
import { describe, it, expect, vi } from "vitest";
import {
  call,
  login,
  PHONES,
  mustSave,
  sendToAirport,
  scanIn,
  readyItem,
  shipment,
  sleep,
  branch,
  payType,
} from "./helpers";
import type { MissingBox, ShipmentRow } from "./types";

const pickupBody = { idChecked: true, who: "receiver" };

describe("item journey", () => {
  it("goes from saved to picked up, step by step", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { boxes: 2 });
    expect((await shipment(s.id)).status).toBe("SAVED");

    const b = await sendToAirport([s.id]);
    expect((await shipment(s.id)).status).toBe("AT_AIRPORT");

    // Dire Dawa driver collects at the airport (he is the only driver there, so he gets the batch)
    const drv = await login(PHONES.direDriver);
    const a1 = await call(drv, "POST", "/scan", { text: `${s.code}-1`, step: "AIRPORT_IN" });
    expect(a1.status).toBe(200);
    expect((await shipment(s.id)).status).toBe("ARRIVED");

    // Driver may NOT scan at the branch
    expect((await call(drv, "POST", "/scan", { text: `${s.code}-1`, step: "BRANCH_IN" })).status).toBe(403);

    // Pickup is refused while a box is still missing
    const w = await login(PHONES.direCounter);
    await call(w, "POST", "/scan", { text: `${s.code}-1`, step: "BRANCH_IN" });
    const early = await call(w, "POST", `/shipments/${s.id}/pickup`, pickupBody);
    expect(early.status).toBe(400);

    const last = await call(w, "POST", "/scan", { text: `${s.code}-2`, step: "BRANCH_IN" });
    expect(last.data.ready).toBe(true);
    expect((await shipment(s.id)).status).toBe("READY");

    const p = await call(w, "POST", `/shipments/${s.id}/pickup`, pickupBody);
    expect(p.status).toBe(200);
    const done = await shipment(s.id);
    expect(done.status).toBe("PICKED_UP");
    expect(done.scans.map((x) => x.step)).toContain("PICKED_UP");
    expect(b.code).toMatch(/^B-ADD-/);
  });

  it("wrong code: not found, nothing changes", async () => {
    const w = await login(PHONES.direCounter);
    expect((await call(w, "POST", "/shipments/ADD-00000/pickup", pickupBody)).status).toBe(404);
    expect((await call(w, "POST", "/scan", { text: "ADD-00000-1", step: "BRANCH_IN" })).status).toBe(404);
    expect((await call(w, "POST", "/scan", { text: "hello", step: "BRANCH_IN" })).status).toBe(400);
  });

  it("ID not checked: pickup is refused", async () => {
    const s = await readyItem();
    const w = await login(PHONES.direCounter);
    expect((await call(w, "POST", `/shipments/${s.id}/pickup`, { idChecked: false, who: "receiver" })).status).toBe(
      400,
    );
    expect((await call(w, "POST", `/shipments/${s.id}/pickup`, { who: "receiver" })).status).toBe(400);
    expect((await shipment(s.id)).status).toBe("READY");
  });

  it("someone else picks up: needs a name and the receiver's OK", async () => {
    const s = await readyItem();
    const w = await login(PHONES.direCounter);
    expect((await call(w, "POST", `/shipments/${s.id}/pickup`, { idChecked: true, who: "other" })).status).toBe(400);
    expect(
      (await call(w, "POST", `/shipments/${s.id}/pickup`, { idChecked: true, who: "other", otherName: "Abdi" })).status,
    ).toBe(400);
    expect(
      (
        await call(w, "POST", `/shipments/${s.id}/pickup`, {
          idChecked: true,
          who: "other",
          otherName: "Abdi",
          approvedHow: "CALL",
        })
      ).status,
    ).toBe(200);
  });

  it("wrong branch: another branch cannot hand it out", async () => {
    const s = await readyItem();
    const other = await login(PHONES.piassaCounter);
    expect((await call(other, "POST", `/shipments/${s.id}/pickup`, pickupBody)).status).toBe(404);
    const sender = await login(PHONES.boleCounter); // the sending branch also cannot hand it out
    expect((await call(sender, "POST", `/shipments/${s.id}/pickup`, pickupBody)).status).toBe(404);
    expect((await shipment(s.id)).status).toBe("READY");
  });

  it("already picked up: second pickup is refused", async () => {
    const s = await readyItem();
    const w = await login(PHONES.direCounter);
    expect((await call(w, "POST", `/shipments/${s.id}/pickup`, pickupBody)).status).toBe(200);
    const again = await call(w, "POST", `/shipments/${s.id}/pickup`, pickupBody);
    expect(again.status).toBe(400);
    expect(again.data.error).toMatch(/already picked up/);
  });

  it("picked up twice at the SAME moment (two clicks): only one wins, money taken once", async () => {
    const s = await readyItem({ payer: "RECEIVER" });
    const w = await login(PHONES.direCounter);
    const cash = await payType("Cash");
    const body = { ...pickupBody, payment: { paymentTypeId: cash.id } };
    const rs = await Promise.all([1, 2, 3].map(() => call(w, "POST", `/shipments/${s.id}/pickup`, body)));
    expect(rs.filter((r) => r.status === 200)).toHaveLength(1);
    const sh = await shipment(s.id);
    expect(sh.payments).toHaveLength(1);
    expect(sh.scans.filter((x) => x.step === "PICKED_UP")).toHaveLength(1);
  });

  it("lost box: shows in the missing list and the item is never READY", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { boxes: 2 });
    const b = await sendToAirport([s.id]);
    const w = await login(PHONES.direCounter);
    await call(w, "POST", "/scan", { text: `${s.code}-1`, step: "BRANCH_IN" });
    const fin = await call(w, "PUT", "/scan", { batchId: b.id });
    expect(fin.status).toBe(200);
    expect(fin.data.missing.map((m: MissingBox) => `${m.code}-${m.box}`)).toEqual([`${s.code}-2`]);
    expect((await shipment(s.id)).status).toBe("ARRIVED");
  });

  it("cancelled item cannot be sent", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const m = await login(PHONES.boleManager);
    expect((await call(m, "POST", `/shipments/${s.id}/cancel`, { reason: "customer changed mind" })).status).toBe(200);
    const dest = await branch("Dire Dawa Center");
    const bt = await call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET1", shipmentIds: [s.id] });
    expect(bt.data.added).toBe(0);
  });

  it("the same box scanned many times at once: one scan record, READY only once, one READY message", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    await sendToAirport([s.id]);
    const w = await login(PHONES.direCounter);
    const rs = await Promise.all(
      [1, 2, 3, 4].map(() => call(w, "POST", "/scan", { text: `${s.code}-1`, step: "BRANCH_IN" })),
    );
    expect(rs.every((r) => r.status === 200)).toBe(true);
    expect(rs.filter((r) => r.data.ready)).toHaveLength(1);
    const sh = await shipment(s.id);
    expect(sh.scans.filter((x) => x.step === "BRANCH_IN")).toHaveLength(1);
    // The app makes the message right after its answer, so on a busy computer it comes a moment later.
    const readyMessages = async () => (await shipment(s.id)).messages.filter((x) => x.kind === "READY");
    await vi.waitFor(async () => expect((await readyMessages()).length).toBeGreaterThan(0), {
      timeout: 10_000,
      interval: 100,
    });
    await sleep(500); // time for a second, wrong one to show up
    expect(await readyMessages()).toHaveLength(1);
  });

  it("quick search finds an item by code, receiver phone and sender name", async () => {
    const c = await login(PHONES.boleCounter);
    const phone = "0912" + String(Date.now()).slice(-6);
    const name = `Searchable Sender ${Date.now()}`;
    const s = await mustSave(c, {
      extra: {
        sender: { phone: "0913" + String(Date.now()).slice(-6), name },
        receiver: { phone, name: "Receiver X" },
      },
    });
    const codes = async (q: string) =>
      (await call(c, "GET", `/search?q=${encodeURIComponent(q)}`)).data.shipments.map((x: ShipmentRow) => x.code);
    expect(await codes(s.code)).toContain(s.code);
    expect(await codes(phone.slice(1))).toContain(s.code);
    expect(await codes(name)).toContain(s.code);
    // another branch does not find it
    const other = await login(PHONES.piassaCounter);
    expect((await call(other, "GET", `/search?q=${encodeURIComponent(name)}`)).data.shipments).toHaveLength(0);
  });

  it("scanning in at the wrong branch is refused", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    await sendToAirport([s.id]);
    const wrong = await login(PHONES.piassaCounter);
    const r = await call(wrong, "POST", "/scan", { text: `${s.code}-1`, step: "BRANCH_IN" });
    expect(r.status).toBe(403);
    expect(r.data.error).toMatch(/NOT for your branch/);
    await scanIn(s.code, 1);
  });
});
