// The owner's map: items on the way to a city with no branch map place can't be drawn.
// The Home page must say so, and not just hide them.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { call, login, PHONES, mustSave, sendToAirport } from "./helpers";
import { testDb } from "./db";
import type { MapNotDrawn, MapRoute } from "./types";

const DIRE = "Dire Dawa Center";
let saved: { lat: number | null; lng: number | null };

beforeAll(async () => {
  const bole = await login(PHONES.boleCounter);
  const item = await mustSave(bole, { to: DIRE });
  await sendToAirport([item.id], DIRE);
  const b = await testDb.branch.findFirstOrThrow({ where: { name: DIRE } });
  saved = { lat: b.lat, lng: b.lng };
});

afterAll(async () => {
  await testDb.branch.updateMany({ where: { name: DIRE }, data: saved });
  await testDb.$disconnect();
});

describe("map: items that can't be drawn", () => {
  it("with a map place: the line is drawn and nothing is listed as not drawn", async () => {
    const o = await login(PHONES.owner);
    const map = (await call(o, "GET", "/dashboard")).data.map;
    expect(map.routes.some((r: MapRoute) => r.to.name === "Dire Dawa")).toBe(true);
    expect(map.notDrawn.find((n: MapNotDrawn) => n.city === "Dire Dawa")).toBeUndefined();
  });

  it("without a map place: no line, and the city is listed with its item count", async () => {
    await testDb.branch.updateMany({ where: { name: DIRE }, data: { lat: null, lng: null } });
    const o = await login(PHONES.owner);
    const map = (await call(o, "GET", "/dashboard")).data.map;
    expect(map.routes.some((r: MapRoute) => r.to.name === "Dire Dawa")).toBe(false);
    const n = map.notDrawn.find((x: MapNotDrawn) => x.city === "Dire Dawa");
    expect(n?.count).toBeGreaterThanOrEqual(1);
  });

  it("a worker who is not the owner gets no map at all (control)", async () => {
    const w = await login(PHONES.boleCounter);
    expect((await call(w, "GET", "/dashboard")).data.map).toBeNull();
  });
});
