// Phase 1 (security round 2): outside libraries must have no known security problems,
// and the Excel download must still work after we forced safe versions.
import { describe, it, expect } from "vitest";
import { execFileSync } from "child_process";
import ExcelJS from "exceljs";
import { BASE, login, PHONES } from "./helpers";

describe("outside libraries", () => {
  it("npm audit finds no known security problems", () => {
    let out = "";
    try {
      out = execFileSync("npm", ["audit", "--json"], { encoding: "utf8" });
    } catch (e) {
      out = (e as { stdout: string }).stdout; // npm audit exits 1 when it finds problems
    }
    const report = JSON.parse(out);
    const names = Object.keys(report.vulnerabilities ?? {});
    expect(names, `Libraries with problems: ${names.join(", ")}`).toEqual([]);
  });

  it("Excel report download still works and can be opened", async () => {
    const token = await login(PHONES.owner);
    const res = await fetch(`${BASE}/api/v1/reports/money?format=xlsx`, {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await res.arrayBuffer());
    const ws = wb.worksheets[0];
    expect(String(ws.getCell("A1").value)).toContain("Money");
    expect(ws.rowCount).toBeGreaterThan(4);
  });
});
