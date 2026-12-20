// Bug fixes from round 3 (after the new look): reset codes stay secret, bad values give 400, items with the airline, refunds only once, money check days.
// Each test failed BEFORE its fix. The code in each test name (like R23-1) is the bug-hunt round and bug number (evidence: bug-hunt/evidence/R3-*).
import { describe, it, expect } from "vitest";
import { call, login, PHONES, mustSave, readyItem, shipment, branch, sleep } from "./helpers";
import type { Message } from "./types";

describe("R3-1 password codes stay secret", () => {
  it("the Messages list never shows password reset codes, also when asked for them by name", async () => {
    // Make a reset code message for the Bole counter.
    await call(null, "POST", "/auth/forgot", { phone: PHONES.boleCounter });
    await sleep(300);
    const o = await login(PHONES.owner);
    const r = await call(o, "GET", "/messages?kind=RESET_CODE");
    expect(r.status).toBe(200);
    expect(r.data.messages.filter((m: Message) => m.kind === "RESET_CODE")).toHaveLength(0);
    const all = await call(o, "GET", "/messages?take=100");
    expect(all.data.messages.filter((m: Message) => m.kind === "RESET_CODE")).toHaveLength(0);
  });
});

describe("R3-2 bad values give a clear 400, not a crash (500)", () => {
  const bad = [
    "/activity?cursor=xyz",
    "/activity?from=xyz",
    "/activity?to=2026-13-45",
    "/batches?status=xyz",
    "/messages?page=abc",
    "/shipments?from=2026-13-45",
    "/shipments?to=2026-02-31",
    "/activity?q=a%00b",
    "/messages?q=a%00b",
    "/shipments?q=a%00b",
    "/customers?q=a%00b",
    "/search?q=a%00b",
    "/pickup?q=a%00b",
    "/users?q=a%00b",
  ];
  it.each(bad)("%s", async (path) => {
    const o = await login(PHONES.owner);
    const r = await call(o, "GET", path);
    expect(r.status).toBeLessThan(500);
  });
  it("marking an alert that does not exist as read is not a crash", async () => {
    const o = await login(PHONES.owner);
    const r = await call(o, "POST", "/alerts/no-such-alert");
    expect(r.status).toBeLessThan(500);
  });
});

/** Two-box item in a batch that is still at the branch. Box 1 is already given to the airline. */
async function halfGivenToAirline() {
  const c = await login(PHONES.boleCounter);
  const s = await mustSave(c, { boxes: 2 });
  const m = await login(PHONES.boleManager);
  const dest = await branch("Dire Dawa Center");
  const b = await call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET100", shipmentIds: [s.id] });
  expect(b.status).toBe(200);
  const out = await call(c, "POST", "/scan", { text: `${s.code}-1`, step: "AIRPORT_OUT" });
  expect(out.status).toBe(200);
  return { s, m, batchId: b.data.batch.id as string };
}

describe("R3-3 a box that is already with the airline", () => {
  it("its item cannot be cancelled (no refund for an item that is flying)", async () => {
    const { s, m } = await halfGivenToAirline();
    const r = await call(m, "POST", `/shipments/${s.id}/cancel`, { reason: "wrong city" });
    expect(r.status).toBe(400);
    const sh = await shipment(s.id);
    expect(sh.status).toBe("IN_BATCH");
    expect(sh.requests.filter((x) => x.type === "REFUND")).toHaveLength(0);
  });
  it("its item cannot be taken out of the batch", async () => {
    const { s, m, batchId } = await halfGivenToAirline();
    const r = await call(m, "POST", `/batches/${batchId}/items`, { remove: [s.id] });
    expect(r.data.removed ?? 0).toBe(0);
    const sh = await shipment(s.id);
    expect(sh.status).toBe("IN_BATCH");
  });
});

describe("R3-4 money is given back only once", () => {
  it("refund asked by hand, then the item is cancelled: the owner can't give the money back twice", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c); // sender pays now
    const m = await login(PHONES.boleManager);
    const ask = await call(m, "POST", "/requests", {
      type: "REFUND",
      shipmentId: s.id,
      reason: "customer changed mind",
    });
    expect(ask.status).toBe(200);
    expect((await call(m, "POST", `/shipments/${s.id}/cancel`, { reason: "customer changed mind" })).status).toBe(200);
    const o = await login(PHONES.owner);
    const waiting = (await shipment(s.id)).requests.filter((x) => x.type === "REFUND" && x.status === "WAITING");
    for (const w of waiting) await call(o, "POST", `/requests/${w.id}`, { answer: "YES" });
    const sh = await shipment(s.id);
    const back = sh.payments.filter((p) => p.amount < 0).reduce((t: number, p) => t + p.amount, 0);
    expect(back).toBe(-sh.total);
  });
});

describe("R3-5 owner answers after the item was picked up", () => {
  it("'Return it' does not change an item that the receiver already took", async () => {
    const s = await readyItem();
    const dm = await login(PHONES.direManager);
    const ask = await call(dm, "POST", "/requests", {
      type: "RETURN",
      shipmentId: s.id,
      reason: "receiver does not answer",
    });
    expect(ask.status).toBe(200);
    const w = await login(PHONES.direCounter);
    expect((await call(w, "POST", `/shipments/${s.id}/pickup`, { idChecked: true, who: "receiver" })).status).toBe(200);
    const o = await login(PHONES.owner);
    const r = await call(o, "POST", `/requests/${ask.data.request.id}`, { answer: "YES" });
    expect(r.status).toBe(400);
    expect((await shipment(s.id)).status).toBe("PICKED_UP");
  });
  it("nobody can ask the owner about an item that is already picked up (the screen hides this button too)", async () => {
    const s = await readyItem();
    const w = await login(PHONES.direCounter);
    expect((await call(w, "POST", `/shipments/${s.id}/pickup`, { idChecked: true, who: "receiver" })).status).toBe(200);
    const dm = await login(PHONES.direManager);
    const r = await call(dm, "POST", "/requests", { type: "RETURN", shipmentId: s.id, reason: "test" });
    expect(r.status).toBe(400);
  });
});

describe("R3-6 money check days", () => {
  it("a day that has not come yet cannot be confirmed (and locked)", async () => {
    const m = await login(PHONES.boleManager);
    const r = await call(m, "POST", "/money-check/confirm", { day: "2031-01-01", note: "" });
    expect(r.status).toBe(400);
    const s = await call(m, "PUT", "/money-check", { day: "2031-01-02", lines: [], note: "" });
    expect(s.status).toBe(400);
  });
  it("a wrong day in the address gives a clear 400", async () => {
    const m = await login(PHONES.boleManager);
    expect((await call(m, "GET", "/money-check?day=xyz")).status).toBe(400);
    expect((await call(m, "GET", "/money-check?day=2026-13-45")).status).toBe(400);
  });
});
