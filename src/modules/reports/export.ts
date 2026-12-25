import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { existsSync } from "fs";
import path from "path";
import { PassThrough } from "stream";
import { finished } from "stream/promises";
import { breathe } from "@/lib/lines";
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

// Cut a text into pieces: Amharic pieces and other pieces. Spaces stay with the piece before.
function pieces(text: string) {
  const out: { am: boolean; t: string }[] = [];
  for (const ch of text) {
    const am = ETHIOPIC.test(ch) || (ch === " " && out.length > 0 && out[out.length - 1].am);
    const last = out[out.length - 1];
    if (last && last.am === am) last.t += ch;
    else out.push({ am, t: ch });
  }
  return out.map((p) => (p.am ? p : { am: false, t: [...p.t].map((c) => (HELV_OK.test(c) ? c : "?")).join("") }));
}

const fileName = (r: Report, ext: string) => `${r.type}-${r.from}-to-${r.to}.${ext}`;

// Speed: a file with thousands of rows takes a second to make. Every few rows we let the app answer other people.
const ROWS_AT_ONCE = 20;

export async function reportToXlsx(r: Report, company: string) {
  const chunks: Buffer[] = [];
  const out = new PassThrough();
  out.on("data", (c: Buffer) => chunks.push(c));
  const ended = finished(out);
  // This writer packs row by row. The normal one makes the whole file in one go, and everybody waits.
  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: out, useStyles: true, useSharedStrings: true });
  wb.creator = company;
  const ws = wb.addWorksheet(r.title.slice(0, 30), { views: [{ state: "frozen", ySplit: 5 }] });
  // A row cannot change after it is written, so the columns come first.
  r.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = Math.max(
      12,
      c.label.length + 4,
      ...r.rows.slice(0, 200).map((row) => String(row[c.key] ?? "").length + 2),
    );
    if (c.type === "money") col.numFmt = "#,##0.00";
  });
  const add = (values: ReportValue[], font?: Partial<ExcelJS.Font>) => {
    const row = ws.addRow(values);
    if (font) row.font = font;
    return row;
  };
  add([`${company} - ${r.title}`], { bold: true, size: 14 }).commit();
  add([`${r.branchName}. From ${r.from} to ${r.to}.`]).commit();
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
    add(
      r.columns.map((c, i) => (row._total && i === 0 ? "Total" : (row[c.key] ?? ""))),
      row._total ? { bold: true } : undefined,
    ).commit();
    if (n % ROWS_AT_ONCE === 0) await breathe();
  }
  ws.commit();
  await wb.commit();
  await ended;
  return new Response(new Uint8Array(Buffer.concat(chunks)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName(r, "xlsx")}"`,
    },
  });
}

export async function reportToPdf(r: Report, company: string) {
  const doc = new PDFDocument({ size: "A4", layout: r.columns.length > 6 ? "landscape" : "portrait", margin: 36 });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((ok) => doc.on("end", () => ok(Buffer.concat(chunks))));

  const amOk = existsSync(AM_FONT(false)) && existsSync(AM_FONT(true));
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
    const parts = (
      amOk && ETHIOPIC.test(text)
        ? pieces(text)
        : [
            {
              am: false,
              t: pieces(text)
                .map((p) => p.t)
                .join(""),
            },
          ]
    ).map((p) => ({ ...p, f: p.am ? AM_FONT(bold) : base }));
    const size = inside(doc)._fontSize;
    const w = (f: string, t: string) => doc.font(f).widthOfString(t);
    let total = parts.reduce((n, p) => n + w(p.f, p.t), 0);
    if (total > width) {
      const dots = w(base, "...");
      while (parts.length && total + dots > width) {
        const last = parts[parts.length - 1];
        const chars = [...last.t];
        chars.pop();
        last.t = chars.join("");
        if (!last.t) parts.pop();
        total = parts.reduce((n, p) => n + w(p.f, p.t), 0);
      }
      parts.push({ am: false, t: "...", f: base });
      total += dots;
    }
    const baseAscent = inside(doc.font(base))._font.ascender;
    let cx = opts.align === "right" ? X + width - total : X;
    for (const p of parts) {
      doc.font(p.f);
      const dy = ((baseAscent - inside(doc)._font.ascender) * size) / 1000;
      doc.text(p.t, cx, Y + dy, { lineBreak: false });
      cx += doc.widthOfString(p.t);
    }
    doc.font(base);
    doc.x = 36;
    doc.y = own ? Y + doc.currentLineHeight(true) : Y;
  };
  const W = doc.page.width - 72;
  doc.fontSize(16);
  write(`${company} - ${r.title}`, true);
  doc.fontSize(10).fillColor("#475569");
  write(`${r.branchName}. From ${r.from} to ${r.to}.`, false);
  write(r.note, false);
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
        ? Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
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
      doc.addPage();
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
  doc.end();
  const buf = await done;
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName(r, "pdf")}"`,
    },
  });
}
