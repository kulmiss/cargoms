// Every long list gives pages (Next and Previous) and the real total, so nothing is cut off.
import { describe, it, expect } from "vitest";
import { call, login, PHONES } from "./helpers";
import type { BatchRow } from "./types";

type List = { path: string; key: string; who: string };
const LISTS: List[] = [
  { path: "/customers", key: "customers", who: PHONES.owner },
  { path: "/batches?status=", key: "batches", who: PHONES.owner },
  { path: "/requests?status=", key: "requests", who: PHONES.owner },
  { path: "/alerts", key: "alerts", who: PHONES.owner },
  { path: "/activity", key: "items", who: PHONES.owner },
];
const join = (path: string, more: string) => path + (path.includes("?") ? "&" : "?") + more;

describe.each(LISTS)("pages for $path", ({ path, key, who }) => {
  it("walking all pages gives every row once, and the same total each time", async () => {
    const t = await login(who);
    const first = (await call(t, "GET", join(path, "page=1&take=5"))).data;
    expect(typeof first.total).toBe("number");
    expect(first.total).toBeGreaterThan(0);
    // Walk up to 6 pages of 5 (or all, when there are fewer).
    const pages = Math.min(6, Math.ceil(first.total / 5));
    const seen = new Set<string>();
    let rows = 0;
    for (let p = 1; p <= pages; p++) {
      const d = (await call(t, "GET", join(path, `page=${p}&take=5`))).data;
      expect(d.total).toBe(first.total);
      rows += d[key].length;
      for (const r of d[key]) seen.add(r.id);
    }
    expect(seen.size).toBe(rows); // no row twice
    expect(rows).toBe(Math.min(first.total, pages * 5));
  });

  it("an unknown sort is refused", async () => {
    const t = await login(who);
    expect((await call(t, "GET", join(path, "page=1&sort=passwordHash"))).status).toBe(400);
  });
});

describe("pages keep the branch wall and the filters", () => {
  it("Bole manager gets only Bole batches, on every page", async () => {
    const t = await login(PHONES.boleManager);
    const first = (await call(t, "GET", "/batches?status=&page=1&take=10")).data;
    expect(first.total).toBeGreaterThan(0);
    for (let p = 1; p <= Math.ceil(first.total / 10); p++) {
      for (const b of (await call(t, "GET", `/batches?status=&page=${p}&take=10`)).data.batches)
        expect(b.branch.name).toBe("Bole");
    }
  });

  it("the step filter and search work on the server", async () => {
    const t = await login(PHONES.owner);
    const done = (await call(t, "GET", "/batches?status=&step=DONE&page=1&take=100")).data.batches;
    expect(done.length).toBeGreaterThan(0);
    for (const b of done) expect(b.status).toBe("DONE");
    const code = done[0].code;
    const found = (await call(t, "GET", `/batches?status=&q=${code}&page=1&take=10`)).data;
    expect(found.batches.map((b: BatchRow) => b.code)).toContain(code);
    expect(found.total).toBeLessThan(10);
  });

  it("the alert kind filter works on the server", async () => {
    const t = await login(PHONES.owner);
    const d = (await call(t, "GET", "/alerts?level=danger&page=1&take=50")).data;
    for (const a of d.alerts) expect(a.level).toBe("danger");
  });

  it("the bell (no page asked) still gets the newest alerts, as before", async () => {
    const t = await login(PHONES.owner);
    const d = (await call(t, "GET", "/alerts")).data;
    expect(Array.isArray(d.alerts)).toBe(true);
    expect(d.total).toBeUndefined();
  });
});

// Round 7: strange page values and filters must give an answer, never a crash (500).
describe.each(LISTS)("strange values for $path", ({ path, who }) => {
  it("a giant page number, a strange size or an unknown filter does not crash", async () => {
    const t = await login(who);
    for (const more of [
      "page=1e309",
      "page=99999999999999999999",
      "page=Infinity&take=Infinity",
      "page=1&status=NOPE",
      "page=1&type=NOPE",
      "page=1&level=NOPE",
      "page=1&step=NOPE",
    ]) {
      const r = await call(t, "GET", join(path, more));
      expect(r.status, more).toBeLessThan(500);
    }
  });
});
