// Fewer clicks, part 2: the flight number together with "Given to airline", "Count all" supplies,
// and alerts that open one question.
import { describe, it, expect } from "vitest";
import { call, login, PHONES, mustSave, branch, readyItem } from "./helpers";
import { testDb } from "./db";

async function batchWithItem() {
  const s = await mustSave(await login(PHONES.boleCounter));
  const m = await login(PHONES.boleManager);
  const dest = await branch("Dire Dawa Center");
  const b = await call(m, "POST", "/batches", { toCityId: dest.cityId });
  expect(b.status).toBe(200);
  const id = b.data.batch.id as string;
  expect((await call(m, "POST", `/batches/${id}/items`, { add: [s.id] })).data.added).toBe(1);
  return { m, id, s };
}
const give = (t: string, id: string, flightNumber?: string) =>
  call(t, "POST", `/batches/${id}/status`, {
    to: "AT_AIRPORT",
    ...(flightNumber === undefined ? {} : { flightNumber }),
  });

describe("Given to airline, with the flight number in the same step", () => {
  it("saves the number and the step together", async () => {
    const { m, id, s } = await batchWithItem();
    for (const empty of [undefined, "", "   "]) {
      const no = await give(m, id, empty);
      expect(no.status).toBe(400);
      expect(no.data.error).toContain("flight number");
    }
    expect((await give(m, id, "X".repeat(21))).status).toBe(400);
    expect((await testDb.batch.findUniqueOrThrow({ where: { id } })).status).toBe("AT_BRANCH");
    expect((await give(m, id, " et 108 ")).status).toBe(200);
    const b = await testDb.batch.findUniqueOrThrow({ where: { id } });
    expect([b.status, b.flightNumber]).toEqual(["AT_AIRPORT", "ET 108"]);
    expect((await testDb.shipment.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("AT_AIRPORT");
    expect((await give(m, id)).status).toBe(400); // only one time
  });
  it("never writes over the number of a coworker", async () => {
    const { m, id } = await batchWithItem();
    expect((await call(m, "PATCH", `/batches/${id}`, { flightNumber: "ET1" })).status).toBe(200);
    const no = await give(m, id, "ET2");
    expect(no.status).toBe(409);
    expect(no.data.error).toContain("ET1");
    expect((await testDb.batch.findUniqueOrThrow({ where: { id } })).status).toBe("AT_BRANCH");
    expect((await give(m, id)).status).toBe(200); // the old way still works
  });
  it("two managers at the same moment: one wins, and one number is saved", async () => {
    const { m, id } = await batchWithItem();
    const r = await Promise.all([give(m, id, "ET11"), give(m, id, "ET22")]);
    expect(r.filter((x) => x.status === 200)).toHaveLength(1);
    const won = r[0].status === 200 ? "ET11" : "ET22";
    expect((await testDb.batch.findUniqueOrThrow({ where: { id } })).flightNumber).toBe(won);
  });
  it("another branch and a counter worker cannot do it", async () => {
    const { id } = await batchWithItem();
    expect((await give(await login(PHONES.boleCounter), id, "ET1")).status).toBe(403);
    expect((await give(await login(PHONES.piassaManager), id, "ET1")).status).toBeGreaterThanOrEqual(403);
  });
});

describe("Count all supplies", () => {
  const items = async () => testDb.supplyItem.findMany({ where: { active: true }, orderBy: { name: "asc" }, take: 3 });
  const count = async (branchId: string, itemId: string) =>
    (await testDb.supplyStock.findUnique({ where: { itemId_branchId: { itemId, branchId } } }))?.count;

  it("saves every typed number, with history, and leaves the others alone", async () => {
    const m = await login(PHONES.boleManager);
    const me = await testDb.user.findUniqueOrThrow({ where: { phone: PHONES.boleManager } });
    const [a, b, other] = await items();
    const old = await count(me.branchId!, other.id);
    const r = await call(m, "POST", "/supplies/count", {
      lines: [
        { itemId: a.id, qty: 321 },
        { itemId: b.id, qty: 0 },
      ],
      reason: "weekly count",
    });
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    expect(r.data.saved).toBe(2);
    expect(await count(me.branchId!, a.id)).toBe(321);
    expect(await count(me.branchId!, b.id)).toBe(0);
    expect(await count(me.branchId!, other.id)).toBe(old);
    const move = await testDb.supplyMove.findFirstOrThrow({
      where: { itemId: a.id, branchId: me.branchId! },
      orderBy: { at: "desc" },
    });
    expect([move.kind, move.countAfter, move.reason]).toEqual(["COUNTED", 321, "weekly count"]);
    await call(m, "POST", "/supplies/count", { lines: [{ itemId: b.id, qty: 200 }] });
  });
  it("saves all or nothing", async () => {
    const m = await login(PHONES.boleManager);
    const me = await testDb.user.findUniqueOrThrow({ where: { phone: PHONES.boleManager } });
    const [a] = await items();
    const before = await count(me.branchId!, a.id);
    for (const lines of [
      [],
      [{ itemId: a.id, qty: -1 }],
      [{ itemId: a.id, qty: 1.5 }],
      [
        { itemId: a.id, qty: 5 },
        { itemId: "nothing", qty: 5 },
      ],
      [
        { itemId: a.id, qty: 5 },
        { itemId: a.id, qty: 6 },
      ],
    ])
      expect((await call(m, "POST", "/supplies/count", { lines })).status).toBe(400);
    expect(await count(me.branchId!, a.id)).toBe(before);
  });
  it("only for people who may change counts, and a manager only changes the own branch", async () => {
    const [a] = await items();
    const lines = [{ itemId: a.id, qty: 77 }];
    expect((await call(await login(PHONES.boleCounter), "POST", "/supplies/count", { lines })).status).toBe(403);
    const dire = await branch("Dire Dawa Center");
    const before = await count(dire.id, a.id);
    await call(await login(PHONES.piassaManager), "POST", "/supplies/count", { branchId: dire.id, lines });
    expect(await count(dire.id, a.id)).toBe(before);
  });
  it("10 saves at the same moment all work", async () => {
    const m = await login(PHONES.boleManager);
    const list = await items();
    const r = await Promise.all(
      Array.from({ length: 10 }, (_, n) =>
        call(m, "POST", "/supplies/count", {
          lines: (n % 2 ? [...list].reverse() : list).map((i) => ({ itemId: i.id, qty: 100 + n })),
        }),
      ),
    );
    expect(r.map((x) => x.status)).toEqual(Array(10).fill(200));
  });
});

describe("Alerts open one question", () => {
  const lastAlert = (title: string) =>
    testDb.alert.findFirstOrThrow({ where: { title }, orderBy: { createdAt: "desc" } });

  it("a return, and a refund after a cancel", async () => {
    const s = await readyItem();
    const rq = await call(await login(PHONES.direManager), "POST", "/requests", {
      type: "RETURN",
      shipmentId: s.id,
      reason: "not wanted",
    });
    expect((await lastAlert(`Return asked: ${s.code}`)).link).toBe(`/requests?answer=${rq.data.request.id}`);
    const paid = await mustSave(await login(PHONES.boleCounter));
    await call(await login(PHONES.boleManager), "POST", `/shipments/${paid.id}/cancel`, { reason: "wrong city" });
    const ask = await testDb.ownerRequest.findFirstOrThrow({ where: { shipmentId: paid.id } });
    expect((await lastAlert(`Refund asked: ${paid.code}`)).link).toBe(`/requests?answer=${ask.id}`);
    const one = await call(await login(PHONES.owner), "GET", `/requests?id=${ask.id}`);
    expect(one.data.requests.map((x: { id: string }) => x.id)).toEqual([ask.id]);
    // The branch wall also holds for one question.
    const wall = await call(await login(PHONES.direManager), "GET", `/requests?id=${ask.id}`);
    expect(wall.data.requests).toEqual([]);
  });
});
