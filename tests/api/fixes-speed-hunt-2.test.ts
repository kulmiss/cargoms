// Speed hunt 2 (25 Dec 2026): login, report files and the search by code were made faster.
// These tests check that they still give the right answers.
import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { BASE, call, login, PASSWORD, PHONES, mustSave, sleep } from "./helpers";

type Found = { code: string };

describe("search by a full item code", () => {
  it("finds the item, in big or small letters, and not for another branch", async () => {
    const counter = await login(PHONES.boleCounter);
    const s = await mustSave(counter);
    for (const q of [s.code, s.code.toLowerCase(), ` ${s.code} `]) {
      const r = await call(counter, "GET", `/search?q=${encodeURIComponent(q)}`);
      expect(r.data.shipments.map((x: Found) => x.code)).toEqual([s.code]);
      expect(r.data.shipments[0]).toMatchObject({ id: s.id, sender: "Test Sender", receiver: "Test Receiver" });
    }
    const other = await login(PHONES.mogadishuCounter);
    expect((await call(other, "GET", `/search?q=${s.code}`)).data.shipments).toEqual([]);
  });

  it("a code that no item has still looks at the names", async () => {
    const counter = await login(PHONES.boleCounter);
    const name = "ZZZ-00001";
    const s = await mustSave(counter, { extra: { sender: { phone: "0911777001", name } } });
    const r = await call(counter, "GET", `/search?q=${name}`);
    expect(r.data.shipments.map((x: Found) => x.code)).toContain(s.code);
    expect(r.data.customers).toHaveLength(1);
  });
});

describe("report files", () => {
  it("the Excel file has the same numbers as the screen, and the same look", async () => {
    const owner = await login(PHONES.owner);
    await mustSave(await login(PHONES.boleCounter));
    const report = (await call(owner, "GET", "/reports/money")).data;
    const res = await fetch(`${BASE}/api/v1/reports/money?format=xlsx`, {
      headers: { authorization: `Bearer ${owner}` },
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await res.arrayBuffer());
    const ws = wb.worksheets[0];
    const cells = (n: number) => (ws.getRow(n).values as unknown[]).slice(1);
    expect(cells(5)).toEqual(report.columns.map((c: { label: string }) => c.label));
    expect(ws.getCell("A5").font.bold).toBe(true);
    expect(ws.getCell("A5").fill).toMatchObject({ fgColor: { argb: "FF2563EB" } });
    expect(ws.views[0]).toMatchObject({ state: "frozen", ySplit: 5 });
    expect(report.rows.length).toBeGreaterThan(1);
    report.rows.forEach((row: Record<string, unknown>, i: number) => {
      const want = report.columns.map((c: { key: string }, k: number) =>
        row._total && k === 0 ? "Total" : (row[c.key] ?? ""),
      );
      expect(want.map((_: unknown, k: number) => ws.getRow(6 + i).getCell(k + 1).value ?? "")).toEqual(want);
    });
    expect(ws.getCell("G6").numFmt).toBe("#,##0.00");
    expect(ws.getRow(5 + report.rows.length).font.bold).toBe(true);
  });
});

describe("many logins at once", () => {
  it("all get in, and the app still answers other people", async () => {
    const worker = await login(PHONES.boleCounter);
    let done = false;
    let longest = 0;
    const others = (async () => {
      while (!done) {
        const t0 = Date.now();
        expect((await call(worker, "GET", "/auth/me")).status).toBe(200);
        longest = Math.max(longest, Date.now() - t0);
        await sleep(10);
      }
    })();
    const all = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        call(
          null,
          "POST",
          "/auth/login",
          { phone: PHONES.boleCounter, password: PASSWORD },
          { "x-forwarded-for": `10.66.2.${i}` },
        ),
      ),
    );
    done = true;
    await others;
    expect(all.map((r) => r.status)).toEqual(Array(12).fill(200));
    expect(longest).toBeLessThan(5000); // a very slow test computer must not make this fail
    const wrong = await call(
      null,
      "POST",
      "/auth/login",
      { phone: PHONES.boleCounter, password: "not-this" },
      { "x-forwarded-for": "10.66.2.99" },
    );
    expect(wrong.status).toBe(401);
    await call(worker, "GET", "/auth/me");
    await call(null, "POST", "/auth/login", { phone: PHONES.boleCounter, password: PASSWORD }); // the count of wrong ones starts again
  });
});
