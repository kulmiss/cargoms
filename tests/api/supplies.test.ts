// Branch supplies (bags, tape...): the owner sends (count goes up at once), two kinds of supplies
// (per shipment / by hand), low alerts, asks to the owner, branch walls and the feature switch.
import { describe, it, expect, beforeAll } from "vitest";
import { randomInt } from "crypto";
import { call, login, PHONES, branch, mustSave, saveItem } from "./helpers";
import type { Alert, Branch, FormSupply, SupplyAsk, SupplyItem, SupplySend } from "./types";

let owner: string, sa: string, boleM: string, boleC: string, piassaM: string, driver: string;
let bole: Awaited<ReturnType<typeof branch>>, piassa: Awaited<ReturnType<typeof branch>>;

const newItem = async (lowAt = 5, kind: "SHIPMENT" | "HAND" = "SHIPMENT") => {
  const r = await call(owner, "POST", "/supplies/items", {
    name: `${kind === "HAND" ? "Tape" : "Bag"} ${randomInt(1e9)}`,
    unit: "piece",
    kind,
    lowAt,
  });
  expect(r.status, JSON.stringify(r.data)).toBe(200);
  return r.data.item as { id: string; name: string };
};
const count = async (token: string, itemId: string, branchId?: string) => {
  const r = await call(token, "GET", `/supplies${branchId ? `?branchId=${branchId}` : ""}`);
  expect(r.status, JSON.stringify(r.data)).toBe(200);
  return r.data.branches[0].counts[itemId] as number;
};
/** Owner sends to Bole (the count goes up at once). */
const fill = async (itemId: string, qty: number) => {
  const s = await call(owner, "POST", "/supplies/sends", { branchId: bole.id, lines: [{ itemId, qty }] });
  expect(s.status, JSON.stringify(s.data)).toBe(200);
};

beforeAll(async () => {
  [owner, sa, boleM, boleC, piassaM, driver] = await Promise.all(
    [
      PHONES.owner,
      PHONES.superAdmin,
      PHONES.boleManager,
      PHONES.boleCounter,
      PHONES.piassaManager,
      PHONES.boleDriver,
    ].map((p) => login(p)),
  );
  [bole, piassa] = await Promise.all([branch("Bole"), branch("Piassa")]);
  await call(sa, "POST", "/features", { key: "supplies", enabled: true, confirm: true });
});

describe("Branch supplies: who can do what", () => {
  it("only the owner makes the supply list", async () => {
    for (const t of [boleM, boleC, driver])
      expect((await call(t, "POST", "/supplies/items", { name: "Hack bag", lowAt: 1 })).status).toBe(403);
    const it1 = await newItem();
    expect((await call(boleM, "PATCH", `/supplies/items/${it1.id}`, { lowAt: 0 })).status).toBe(403);
    const ch = await call(owner, "PATCH", `/supplies/items/${it1.id}`, { lowAt: 7 });
    expect(ch.status).toBe(200);
    expect(ch.data.item.lowAt).toBe(7);
    expect(ch.data.item.unit).toBe("piece"); // a change keeps what was not sent
    expect(ch.data.item.active).toBe(true);
  });

  it("counter and driver cannot see counts; only the owner gives supplies", async () => {
    expect((await call(boleC, "GET", "/supplies")).status).toBe(403);
    expect((await call(driver, "GET", "/supplies")).status).toBe(403);
    expect((await call(boleC, "GET", "/supplies/items")).status).toBe(200); // the counter form needs the list
    const it1 = await newItem();
    expect(
      (await call(boleM, "POST", "/supplies/sends", { branchId: bole.id, lines: [{ itemId: it1.id, qty: 5 }] })).status,
    ).toBe(403);
    expect((await call(boleC, "POST", "/supplies/asks", { lines: [{ itemId: it1.id, qty: 5 }] })).status).toBe(403);
  });
});

describe("Branch supplies: owner sends, the count goes up at once", () => {
  it("the same thing twice in one send is added together; the branch is told", async () => {
    const it1 = await newItem();
    const s = await call(owner, "POST", "/supplies/sends", {
      branchId: bole.id,
      lines: [
        { itemId: it1.id, qty: 60 },
        { itemId: it1.id, qty: 40 },
      ],
    });
    expect(s.status).toBe(200);
    expect(await count(boleM, it1.id)).toBe(100);
    expect(await count(piassaM, it1.id)).toBe(0);
    const moves = (await call(boleM, "GET", `/supplies/moves?itemId=${it1.id}`)).data.moves;
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ kind: "GOT", qty: 100, countAfter: 100 });
    expect((await call(boleM, "GET", "/alerts")).data.alerts.some((a: Alert) => a.type === "supply_send")).toBe(true);
    // The old "we got them" step is gone
    expect((await call(boleM, "POST", `/supplies/sends/${s.data.send.id}/got`, {})).status).toBe(404);
  });

  it("an item needs a kind; a wrong kind is refused", async () => {
    expect(
      (await call(owner, "POST", "/supplies/items", { name: `Odd ${randomInt(1e9)}`, kind: "MAGIC", lowAt: 1 })).status,
    ).toBe(400);
    const h = await newItem(1, "HAND");
    expect((await call(owner, "GET", "/supplies/items")).data.items.find((i: SupplyItem) => i.id === h.id).kind).toBe(
      "HAND",
    );
  });
});

describe("Branch supplies: used by hand (tape, pens)", () => {
  it("'Use' takes 1 off; the shipment form does not show it and refuses it", async () => {
    const t = await newItem(0, "HAND");
    await fill(t.id, 5);
    expect((await call(boleM, "POST", "/supplies/change", { itemId: t.id, kind: "USE", qty: 1 })).status).toBe(200);
    expect(await count(boleM, t.id)).toBe(4);
    const fd = (await call(boleC, "GET", "/shipments/form-data")).data;
    expect(fd.supplies.some((x: FormSupply) => x.id === t.id)).toBe(false);
    const r = await saveItem(boleC, { extra: { supplies: [{ itemId: t.id, qty: 1 }] } });
    expect(r.status).toBe(400);
    expect(r.data.error).toMatch(/by hand/);
    expect(await count(boleM, t.id)).toBe(4);
    const moves = (await call(boleM, "GET", `/supplies/moves?itemId=${t.id}`)).data.moves;
    expect(moves[0]).toMatchObject({ kind: "USED_HAND", qty: -1, countAfter: 4 });
  });

  it("'Use' is only for things used by hand (bags go down with shipments)", async () => {
    const b = await newItem(0, "SHIPMENT");
    await fill(b.id, 5);
    const r = await call(boleM, "POST", "/supplies/change", { itemId: b.id, kind: "USE", qty: 1 });
    expect(r.status).toBe(400);
    expect(await count(boleM, b.id)).toBe(5);
  });

  it("'Use' below the alert number sends a low alert", async () => {
    const t = await newItem(3, "HAND");
    await fill(t.id, 3);
    await call(boleM, "POST", "/supplies/change", { itemId: t.id, kind: "USE", qty: 1 });
    expect(
      (await call(owner, "GET", "/alerts")).data.alerts.some(
        (a: Alert) => a.type === "supply_low" && a.title.includes(t.name),
      ),
    ).toBe(true);
  });
});

describe("Branch supplies: shipments use them", () => {
  it("saving a shipment takes the bags off the sending branch, and the form remembers them", async () => {
    const it1 = await newItem(0);
    await fill(it1.id, 20);
    const s = await mustSave(boleC, { extra: { supplies: [{ itemId: it1.id, qty: 3 }] } });
    expect(await count(boleM, it1.id)).toBe(17);
    const fd = (await call(boleC, "GET", "/shipments/form-data")).data;
    expect(fd.supplies.some((x: FormSupply) => x.id === it1.id)).toBe(true);
    expect(fd.lastSupplies).toEqual([{ itemId: it1.id, qty: 3 }]);
    const moves = (await call(boleM, "GET", `/supplies/moves?itemId=${it1.id}`)).data.moves;
    expect(moves[0]).toMatchObject({ kind: "USED", qty: -3, countAfter: 17, shipmentCode: s.code });
  });

  it("a shipment is never stopped by a wrong count: it goes below 0 and an alert asks to count again", async () => {
    const it1 = await newItem(0);
    await mustSave(boleC, { extra: { supplies: [{ itemId: it1.id, qty: 2 }] } });
    expect(await count(boleM, it1.id)).toBe(-2);
    const al = (await call(boleM, "GET", "/alerts")).data.alerts;
    expect(al.some((a: Alert) => a.type === "supply_wrong" && a.title.includes(it1.name))).toBe(true);
  });

  it("a supply that is not in use is refused, and nothing is saved", async () => {
    const it1 = await newItem(0);
    await call(owner, "PATCH", `/supplies/items/${it1.id}`, { active: false });
    const r = await saveItem(boleC, { extra: { supplies: [{ itemId: it1.id, qty: 1 }] } });
    expect(r.status).toBe(400);
    expect(r.data.error).toMatch(/not used any more/);
  });
});

describe("Branch supplies: low alerts", () => {
  it("under the alert number: Bole manager and the owner get an alert, Piassa does not", async () => {
    const it1 = await newItem(5);
    await fill(it1.id, 6);
    await mustSave(boleC, { extra: { supplies: [{ itemId: it1.id, qty: 2 }] } });
    expect(await count(boleM, it1.id)).toBe(4);
    const seen = async (t: string) =>
      (await call(t, "GET", "/alerts")).data.alerts.some(
        (a: Alert) => a.type === "supply_low" && a.title.includes(it1.name),
      );
    expect(await seen(boleM)).toBe(true);
    expect(await seen(owner)).toBe(true);
    expect(await seen(sa)).toBe(true);
    expect(await seen(piassaM)).toBe(false);
    expect(await seen(boleC)).toBe(false); // counter has no "low alert" right
  });
});

describe("Branch supplies: count again", () => {
  it("a manager fixes the count of their own branch only", async () => {
    const it1 = await newItem(0);
    await fill(it1.id, 30);
    expect((await call(boleM, "POST", "/supplies/change", { itemId: it1.id, kind: "COUNTED", qty: 25 })).status).toBe(
      200,
    );
    expect(await count(boleM, it1.id)).toBe(25);
    expect(
      (await call(boleM, "POST", "/supplies/change", { itemId: it1.id, kind: "TAKEN_OUT", qty: 1, reason: "old way" }))
        .status,
    ).toBe(400);
    // Piassa manager sending Bole's id still changes only Piassa (branch wall)
    expect(
      (
        await call(piassaM, "POST", "/supplies/change", {
          branchId: bole.id,
          itemId: it1.id,
          kind: "COUNTED",
          qty: 999,
          reason: "Try other branch",
        })
      ).status,
    ).toBe(200);
    expect(await count(boleM, it1.id)).toBe(25);
    expect(await count(piassaM, it1.id)).toBe(999);
    expect(
      (
        await call(boleC, "POST", "/supplies/change", {
          itemId: it1.id,
          kind: "COUNTED",
          qty: 1,
          reason: "Counter try",
        })
      ).status,
    ).toBe(403);
  });

  it("a one-branch manager only sees their own branch counts and history", async () => {
    const it1 = await newItem(0);
    await fill(it1.id, 9);
    expect(await count(piassaM, it1.id, bole.id)).toBe(0); // asked for Bole, got Piassa
    const r = await call(piassaM, "GET", `/supplies?branchId=${bole.id}`);
    expect(r.data.branches.map((b: Branch) => b.id)).toEqual([piassa.id]);
    const moves = (await call(piassaM, "GET", `/supplies/moves?branchId=${bole.id}&itemId=${it1.id}`)).data.moves;
    expect(moves).toHaveLength(0);
    const sends = (await call(piassaM, "GET", "/supplies/sends")).data.sends;
    expect(sends.every((s: SupplySend) => s.branchId === piassa.id)).toBe(true);
    // The owner sees every branch
    const all = (await call(owner, "GET", "/supplies")).data;
    expect(all.branches.length).toBeGreaterThan(2);
  });
});

describe("Branch supplies: asks go to the owner", () => {
  it("the branch asks, the owner gives what was asked (once), or says no", async () => {
    const it1 = await newItem(0);
    const a = await call(boleM, "POST", "/supplies/asks", { lines: [{ itemId: it1.id, qty: 50 }], note: "Busy week" });
    expect(a.status).toBe(200);
    expect(
      (await call(owner, "GET", "/alerts")).data.alerts.some(
        (x: Alert) => x.type === "supply_ask" && x.body === "Busy week",
      ),
    ).toBe(true);
    // Piassa does not see Bole's ask
    expect(
      (await call(piassaM, "GET", "/supplies/asks")).data.asks.some((x: SupplyAsk) => x.id === a.data.ask.id),
    ).toBe(false);
    const give = () =>
      call(owner, "POST", "/supplies/sends", {
        branchId: bole.id,
        askId: a.data.ask.id,
        lines: [{ itemId: it1.id, qty: 50 }],
      });
    const [g1, g2] = await Promise.all([give(), give()]);
    expect([g1.status, g2.status].sort()).toEqual([200, 409]);
    const ask = (await call(boleM, "GET", "/supplies/asks")).data.asks.find((x: SupplyAsk) => x.id === a.data.ask.id);
    expect(ask.status).toBe("SENT");

    const b = await call(boleM, "POST", "/supplies/asks", { lines: [{ itemId: it1.id, qty: 500 }] });
    expect((await call(owner, "POST", `/supplies/asks/${b.data.ask.id}`, { note: "" })).status).toBe(400);
    expect((await call(owner, "POST", `/supplies/asks/${b.data.ask.id}`, { note: "Too many" })).status).toBe(200);
    expect((await call(owner, "POST", `/supplies/asks/${b.data.ask.id}`, { note: "Again" })).status).toBe(409);
  });
});

describe("Branch supplies: feature switch", () => {
  it("turned off: the pages are closed and shipments do not change counts", async () => {
    const it1 = await newItem(0);
    await fill(it1.id, 10);
    expect((await call(sa, "POST", "/features", { key: "supplies", enabled: false, confirm: true })).status).toBe(200);
    try {
      expect((await call(boleM, "GET", "/supplies")).status).toBe(403);
      expect((await call(owner, "POST", "/supplies/items", { name: "Off bag", lowAt: 1 })).status).toBe(403);
      expect((await call(boleC, "GET", "/shipments/form-data")).data.supplies).toBeNull();
      await mustSave(boleC, { extra: { supplies: [{ itemId: it1.id, qty: 3 }] } });
    } finally {
      await call(sa, "POST", "/features", { key: "supplies", enabled: true, confirm: true });
    }
    expect(await count(boleM, it1.id)).toBe(10);
  });
});
