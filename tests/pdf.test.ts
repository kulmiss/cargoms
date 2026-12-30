// Round 19: report PDFs printed Amharic names as nonsense letters
// (for example "አዲስ አበባ" came out as "ò5 `c."). See bug-hunt/evidence/R19-1-*.
import { describe, it, expect } from "vitest";
import { inflateSync } from "zlib";
import ExcelJS from "exceljs";
import { round2 } from "@/lib/money";
import { reportToPdf, reportToXlsx } from "@/modules/reports/export";
import type { ReportRow } from "@/modules/reports/service";

const report = (rows: ReportRow[], branchName = "All branches") => ({
  type: "not_picked_up",
  title: "Not picked up",
  note: "Test.",
  from: "2026-01-01",
  to: "2026-01-02",
  today: "2026-01-02",
  branchName,
  columns: [
    { key: "receiver", label: "Receiver" },
    { key: "total", label: "Price", type: "money" as const },
  ],
  rows,
});

async function pdfOf(r: ReturnType<typeof report>) {
  const res = await reportToPdf(r, "Cargo");
  return Buffer.from(await res.arrayBuffer());
}

// All the text drawing commands of the PDF, unpacked, in one string.
function streams(pdf: Buffer) {
  const out: string[] = [];
  const s = pdf.toString("latin1");
  for (const m of s.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const start = m.index! + m[0].indexOf("\n") + 1;
    try {
      out.push(inflateSync(pdf.subarray(start, start + m[1].length)).toString("latin1"));
    } catch {
      /* not packed */
    }
  }
  return out.join("\n");
}

describe("R19-1 report PDF with Amharic names", () => {
  it("puts a font with Amharic letters in the PDF and uses it for the Amharic name", async () => {
    const pdf = await pdfOf(
      report(
        [
          { receiver: "አበበ በቀለ", total: 10 },
          { receiver: "Abebe Bekele", total: 5 },
        ],
        "አዲስ አበባ",
      ),
    );
    expect(/NotoSansEthiopic/.test(pdf.toString("latin1"))).toBe(true);
  });

  it("a PDF with only English letters stays small (no extra font)", async () => {
    const pdf = await pdfOf(report([{ receiver: "Abebe Bekele", total: 5 }]));
    expect(/NotoSansEthiopic/.test(pdf.toString("latin1"))).toBe(false);
    expect(streams(pdf)).toMatch(/Tj|TJ/);
  });

  it("a name with both Amharic and English letters works", async () => {
    const pdf = await pdfOf(report([{ receiver: "አበበ (Abebe) 0911", total: 1 }]));
    const s = pdf.toString("latin1");
    expect(/NotoSansEthiopic/.test(s)).toBe(true);
    expect(/Helvetica/.test(s)).toBe(true);
  });
});

describe("UI hunt 6: files look like the screen", () => {
  it("Arabic names get their own font, also next to Amharic and English", async () => {
    const pdf = await pdfOf(report([{ receiver: "محمد علي (Mohamed) አበበ", total: 1 }]));
    const s = pdf.toString("latin1");
    for (const font of [/NotoSansArabic/, /NotoSansEthiopic/, /Helvetica/]) expect(font.test(s)).toBe(true);
  });

  it("a long note under the title goes on the next line, and is not cut off", async () => {
    const note =
      "VAT of the items saved in each month, in the sending country. Whole months are always counted. Money given back, and cancelled or returned items nobody paid, are taken away.";
    const pdf = await pdfOf({ ...report([{ receiver: "Abebe", total: 1 }]), note });
    const words = [...streams(pdf).matchAll(/<([0-9a-f]+)>/gi)]
      .map((m) => Buffer.from(m[1], "hex").toString("latin1"))
      .join("");
    expect(words).toContain("are taken away.");
    expect(words).not.toContain("...");
  });

  it("nothing is never -0", () => {
    expect(Object.is(round2(-0), 0)).toBe(true);
  });

  const excel = async (calendar?: "ethiopian") => {
    const r = report([{ receiver: "2026-12-24", total: 5 }]);
    const res = await reportToXlsx(r, "Cargo", calendar);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await res.arrayBuffer());
    return wb.worksheets[0];
  };
  it("Excel has real dates that look like the screen, and fits the paper", async () => {
    const ws = await excel();
    const c = ws.getCell("A6");
    expect(c.value).toEqual(new Date("2026-12-24T00:00:00Z"));
    expect(c.numFmt).toBe("d mmm yyyy");
    expect(ws.getCell("A2").value).toBe("All branches. From 1 Jan 2026 to 2 Jan 2026.");
    expect(ws.pageSetup).toMatchObject({ fitToPage: true, fitToWidth: 1, fitToHeight: 0 });
  });
  it("Excel uses Ethiopian dates when the company does", async () => {
    expect((await excel("ethiopian")).getCell("A6").value).toBe("15 Tahsas 2019");
  });
});
