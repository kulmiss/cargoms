import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { existsSync } from "fs";
import path from "path";
import { PassThrough } from "stream";
import { finished } from "stream/promises";
import { breathe } from "@/lib/lines";
import { formatDayKey, type Calendar } from "@/lib/dates";
import type { Report, ReportValue } from "./service";

/** pdfkit keeps the current font size and font in fields that its types do not list. */
type PdfInside = { _fontSize: number; _font: { ascender: number } };
const inside = (d: PDFKit.PDFDocument) => d as unknown as PdfInside;

// Amharic letters (Ethiopic) are not in the normal PDF font (Helvetica), so they came out
// as nonsense. We add a free font (Noto Sans Ethiopic, OFL license) only when a PDF needs it.
const ETHIOPIC = /[\u1200-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]/;
const AM_FONT = (bold: boolean) =>
  path.join(process.cwd(), "assets/fonts", bold ? "NotoSansEthiopic-Bold.ttf" : "NotoSansEthiopic-Regular.ttf");
// Helvetica can only show these letters. Any other letter is shown as "?" (not nonsense).
const HELV_OK = /^[\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]*$/;

// Arabic letters (names in Somalia, Sudan, Djibouti): the same, with the font Noto Sans Arabic (also OFL).
const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/;
const AR_FONT = (bold: boolean) =>
  path.join(process.cwd(), "assets/fonts", bold ? "NotoSansArabic-Bold.ttf" : "NotoSansArabic-Regular.ttf");

type Letters = "" | "am" | "ar";
// Cut a text into pieces: Amharic, Arabic and other pieces. Spaces stay with the piece before.
// Letters of a font we do not have become "?".
function pieces(text: string, has: { am: boolean; ar: boolean }) {
  const out: { font: Letters; t: string }[] = [];
  for (const ch of text) {
    const last = out[out.length - 1];
    const font: Letters =
      ch === " " && last ? last.font : has.am && ETHIOPIC.test(ch) ? "am" : has.ar && ARABIC.test(ch) ? "ar" : "";
    if (last && last.font === font) last.t += ch;
    // Arabic is drawn from right to left, so a space at its end would land in front of it.
    else if (last?.font === "ar" && last.t.endsWith(" ")) {
      last.t = last.t.trimEnd();
      out.push({ font, t: ` ${ch}` });
    } else out.push({ font, t: ch });
  }
  return out.map((p) => (p.font ? p : { font: p.font, t: [...p.t].map((c) => (HELV_OK.test(c) ? c : "?")).join("") }));
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** "From 24 Nov 2026 to 25 Dec 2026", in the calendar of the company, like on the screen. */
const range = (r: Report, calendar: Calendar) =>
  r.noDates
    ? `${r.branchName}. How it is on ${formatDayKey(r.today, calendar)}.`
    : `${r.branchName}. From ${formatDayKey(r.from, calendar)} to ${formatDayKey(r.to, calendar)}.`;

const fileName = (r: Report, ext: string) =>
  r.noDates ? `${r.type}-${r.today}.${ext}` : `${r.type}-${r.from}-to-${r.to}.${ext}`;

// Speed: a file with thousands of rows takes a second to make. Every few rows we let the app answer other people.
const ROWS_AT_ONCE = 20;

/** One Excel file, with one page (tab) for each report. */
export async function reportsXlsx(reports: Report[], company: string, calendar: Calendar) {
  const chunks: Buffer[] = [];
  const out = new PassThrough();
  out.on("data", (c: Buffer) => chunks.push(c));
  const ended = finished(out);
  // This writer packs row by row. The normal one makes the whole file in one go, and everybody waits.
  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: out, useStyles: true, useSharedStrings: true });
  wb.creator = company;
  for (const r of reports) await addSheet(wb, r, company, calendar);
  await wb.commit();
  await ended;
  return Buffer.concat(chunks);
}

async function addSheet(wb: ExcelJS.stream.xlsx.WorkbookWriter, r: Report, company: string, calendar: Calendar) {
  const ws = wb.addWorksheet(r.title.slice(0, 30), {
    views: [{ state: "frozen", ySplit: 5 }],
    // On paper: all columns on one page (before, the last ones, like Total, came out on another page).
    pageSetup: {
      paperSize: 9, // A4
      orientation: r.columns.length > 6 ? "landscape" : "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });
  // A row cannot change after it is written, so the columns come first.
  r.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    // Not wider than 60: one long note made a column as wide as three screens. Over 255, Excel calls the file broken.
    col.width = Math.min(
      60,
      Math.max(12, c.label.length + 4, ...r.rows.slice(0, 200).map((row) => String(row[c.key] ?? "").length + 2)),
    );
    if (c.type === "money") col.numFmt = "#,##0.00";
  });
  // A real date in Excel: it looks like on the screen (24 Dec 2026) and can still be sorted.
  // Excel does not know the Ethiopian calendar, so there it is a text.
  const cell = (v: ReportValue, type?: string) => {
    if (type || typeof v !== "string" || !DAY.test(v)) return v ?? "";
    return calendar === "ethiopian" ? formatDayKey(v, calendar) : new Date(`${v}T00:00:00Z`);
  };
  const add = (values: (ReportValue | Date)[], font?: Partial<ExcelJS.Font>) => {
    const row = ws.addRow(values);
    if (font) row.font = font;
    return row;
  };
  add([`${company} - ${r.title}`], { bold: true, size: 14 }).commit();
  add([range(r, calendar)]).commit();
  add([r.note], { italic: true, color: { argb: "FF64748B" } }).commit();
  // The empty line above the table (the table always starts on line 5), or the warning.
  if (r.warning) add([r.warning], { bold: true, color: { argb: "FFB45309" } }).commit();
  else add([]).commit();
  const head = add(
    r.columns.map((c) => c.label),
    { bold: true, color: { argb: "FFFFFFFF" } },
  );
  head.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } }));
  head.commit();
  for (const [n, row] of r.rows.entries()) {
    const line = add(
      r.columns.map((c, i) => (row._total && i === 0 ? "Total" : cell(row[c.key], c.type))),
      row._total ? { bold: true } : undefined,
    );
    line.eachCell((c) => {
      if (c.value instanceof Date) c.numFmt = "d mmm yyyy";
    });
    line.commit();
    if (n % ROWS_AT_ONCE === 0) await breathe();
  }
  ws.commit();
}

export async function reportToXlsx(r: Report, company: string, calendar: Calendar = "gregorian") {
  return new Response(new Uint8Array(await reportsXlsx([r], company, calendar)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName(r, "xlsx")}"`,
    },
  });
}

/** One PDF file. Each report starts on a new page. */
export async function reportsPdf(reports: Report[], company: string, calendar: Calendar) {
  const doc = new PDFDocument({ autoFirstPage: false });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((ok) => doc.on("end", () => ok(Buffer.concat(chunks))));
  for (const r of reports) await addPages(doc, r, company, calendar);
  doc.end();
  return done;
}

async function addPages(doc: PDFKit.PDFDocument, r: Report, company: string, calendar: Calendar) {
  const page = { size: "A4", layout: r.columns.length > 6 ? "landscape" : "portrait", margin: 36 } as const;
  doc.addPage(page);
  doc.fillColor("#000000");
  const has = {
    am: existsSync(AM_FONT(false)) && existsSync(AM_FONT(true)),
    ar: existsSync(AR_FONT(false)) && existsSync(AR_FONT(true)),
  };
  // Write one text on one line. Amharic pieces use the Amharic font; the rest uses Helvetica.
  // We place each piece ourselves, so the line never breaks, too long text ends with "...",
  // and Amharic and English letters sit on the same line.
  const write = (
    text: string,
    bold: boolean,
    x?: number,
    y?: number,
    opts: { width?: number; align?: string } = {},
  ) => {
    const base = bold ? "Helvetica-Bold" : "Helvetica";
    text = [...text].slice(0, 300).join(""); // a cell never shows more than this
    const own = x === undefined;
    const X = own ? 36 : x!;
    const Y = own ? doc.y : y!;
    const width = opts.width ?? doc.page.width - 72;
    // Arabic goes from right to left, and its letters join: the whole piece must be drawn at once ("features").
    const parts = pieces(text, has).map((p) => ({
      ...p,
      f: p.font === "am" ? AM_FONT(bold) : p.font === "ar" ? AR_FONT(bold) : base,
      how: p.font === "ar" ? { features: [] as PDFKit.Mixins.OpenTypeFeatures[] } : {},
    }));
    const size = inside(doc)._fontSize;
    const w = (p: { f: string; t: string; how: object }) => doc.font(p.f).widthOfString(p.t, p.how);
    let total = parts.reduce((n, p) => n + w(p), 0);
    if (total > width) {
      const end = { font: "" as Letters, t: "...", f: base, how: {} };
      const dots = w(end);
      while (parts.length && total + dots > width) {
        const last = parts[parts.length - 1];
        const chars = [...last.t];
        chars.pop();
        last.t = chars.join("");
        if (!last.t) parts.pop();
        total = parts.reduce((n, p) => n + w(p), 0);
      }
      parts.push(end);
      total += dots;
    }
    const baseAscent = inside(doc.font(base))._font.ascender;
    let cx = opts.align === "right" ? X + width - total : X;
    for (const p of parts) {
      doc.font(p.f);
      const dy = ((baseAscent - inside(doc)._font.ascender) * size) / 1000;
      doc.text(p.t, cx, Y + dy, { lineBreak: false, ...p.how });
      cx += w(p);
    }
    doc.font(base);
    doc.x = 36;
    doc.y = own ? Y + doc.currentLineHeight(true) : Y;
  };
  const W = doc.page.width - 72;
  doc.fontSize(16);
  write(`${company} - ${r.title}`, true);
  doc.fontSize(10).fillColor("#475569");
  write(range(r, calendar), false);
  // On more lines when it is long. Before, the end was cut off ("Money given back, and canc..."). Always English.
  doc.font("Helvetica").text(r.note, 36, doc.y, { width: W });
  if (r.warning) {
    doc.fillColor("#b45309").font("Helvetica-Bold").text(r.warning, 36, doc.y, { width: W });
    doc.fillColor("#475569");
  }
  doc.moveDown(0.8);

  const n = r.columns.length;
  const widths = r.columns.map((c) => (c.type ? Math.max(1, c.label.length / 9) : 1.6));
  const sum = widths.reduce((a, b) => a + b, 0);
  const colW = widths.map((w) => (w / sum) * W);
  const rowH = 18;
  const fmt = (v: ReportValue, t?: string) =>
    v == null || v === ""
      ? ""
      : t === "money"
        ? (Number(v) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : DAY.test(String(v))
          ? formatDayKey(String(v), calendar)
          : String(v);

  const header = () => {
    let x = 36;
    const y = doc.y;
    doc.rect(36, y, W, rowH).fill("#2563EB");
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(8.5);
    r.columns.forEach((c, i) => {
      doc.text(c.label, x + 4, y + 5, {
        width: colW[i] - 8,
        align: c.type ? "right" : "left",
        lineBreak: false,
        ellipsis: true,
      });
      x += colW[i];
    });
    doc.y = y + rowH;
  };
  header();
  for (const [idx, row] of r.rows.entries()) {
    if (idx && idx % ROWS_AT_ONCE === 0) await breathe();
    if (doc.y + rowH > doc.page.height - 40) {
      doc.addPage(page);
      header();
    }
    const y = doc.y;
    if (row._total) doc.rect(36, y, W, rowH).fill("#E2E8F0");
    else if (idx % 2) doc.rect(36, y, W, rowH).fill("#F8FAFC");
    doc
      .fillColor("#0F172A")
      .font(row._total ? "Helvetica-Bold" : "Helvetica")
      .fontSize(8.5);
    let x = 36;
    for (let i = 0; i < n; i++) {
      const c = r.columns[i];
      const v = row._total && i === 0 ? "Total" : fmt(row[c.key], c.type);
      write(v, !!row._total, x + 4, y + 5, { width: colW[i] - 8, align: c.type ? "right" : "left" });
      x += colW[i];
    }
    doc.y = y + rowH;
  }
  if (!r.rows.length)
    doc
      .fillColor("#64748B")
      .fontSize(10)
      .text("No data for these dates.", 36, doc.y + 8);
  doc
    .fontSize(8)
    .fillColor("#94A3B8")
    .text(`Made on ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`, 36, doc.page.height - 30, {
      lineBreak: false,
    });
}

export async function reportToPdf(r: Report, company: string, calendar: Calendar = "gregorian") {
  return new Response(new Uint8Array(await reportsPdf([r], company, calendar)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName(r, "pdf")}"`,
    },
  });
}
