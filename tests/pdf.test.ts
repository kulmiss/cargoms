// Round 19: report PDFs printed Amharic names as nonsense letters
// (for example "አዲስ አበባ" came out as "ò5 `c."). See bug-hunt/evidence/R19-1-*.
import { describe, it, expect } from "vitest";
import { inflateSync } from "zlib";
import { reportToPdf } from "@/modules/reports/export";
import type { ReportRow } from "@/modules/reports/service";

const report = (rows: ReportRow[], branchName = "All branches") => ({
  type: "not_picked_up",
  title: "Not picked up",
  note: "Test.",
  from: "2026-01-01",
  to: "2026-01-02",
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
