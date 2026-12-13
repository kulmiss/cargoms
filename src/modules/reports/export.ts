import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type { Report } from "./service";

const fileName = (r: Report, ext: string) => `${r.type}-${r.from}-to-${r.to}.${ext}`;

export async function reportToXlsx(r: Report, company: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = company;
  const ws = wb.addWorksheet(r.title.slice(0, 30));
  ws.addRow([`${company} - ${r.title}`]).font = { bold: true, size: 14 };
  ws.addRow([`${r.branchName}. From ${r.from} to ${r.to}.`]);
  ws.addRow([r.note]).font = { italic: true, color: { argb: "FF64748B" } };
  ws.addRow([]);
  const head = ws.addRow(r.columns.map((c) => c.label));
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } }));
  for (const row of r.rows) {
    const x = ws.addRow(r.columns.map((c, i) => (row._total && i === 0 ? "Total" : row[c.key] ?? "")));
    if (row._total) x.font = { bold: true };
  }
  r.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = Math.max(12, c.label.length + 4, ...r.rows.slice(0, 200).map((row) => String(row[c.key] ?? "").length + 2));
    if (c.type === "money") col.numFmt = "#,##0.00";
  });
  ws.views = [{ state: "frozen", ySplit: 5 }];
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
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

  const W = doc.page.width - 72;
  doc.font("Helvetica-Bold").fontSize(16).text(`${company} - ${r.title}`);
  doc.font("Helvetica").fontSize(10).fillColor("#475569").text(`${r.branchName}. From ${r.from} to ${r.to}.`).text(r.note).moveDown(0.8);

  const n = r.columns.length;
  const widths = r.columns.map((c) => (c.type ? Math.max(1, c.label.length / 9) : 1.6));
  const sum = widths.reduce((a, b) => a + b, 0);
  const colW = widths.map((w) => (w / sum) * W);
  const rowH = 18;
  const fmt = (v: any, t?: string) => (v == null || v === "" ? "" : t === "money" ? Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(v));

  const header = () => {
    let x = 36;
    const y = doc.y;
    doc.rect(36, y, W, rowH).fill("#2563EB");
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(8.5);
    r.columns.forEach((c, i) => { doc.text(c.label, x + 4, y + 5, { width: colW[i] - 8, align: c.type ? "right" : "left", lineBreak: false, ellipsis: true }); x += colW[i]; });
    doc.y = y + rowH;
  };
  header();
  r.rows.forEach((row, idx) => {
    if (doc.y + rowH > doc.page.height - 40) { doc.addPage(); header(); }
    const y = doc.y;
    if (row._total) doc.rect(36, y, W, rowH).fill("#E2E8F0");
    else if (idx % 2) doc.rect(36, y, W, rowH).fill("#F8FAFC");
    doc.fillColor("#0F172A").font(row._total ? "Helvetica-Bold" : "Helvetica").fontSize(8.5);
    let x = 36;
    for (let i = 0; i < n; i++) {
      const c = r.columns[i];
      const v = row._total && i === 0 ? "Total" : fmt(row[c.key], c.type);
      doc.text(v, x + 4, y + 5, { width: colW[i] - 8, align: c.type ? "right" : "left", lineBreak: false, ellipsis: true });
      x += colW[i];
    }
    doc.y = y + rowH;
  });
  if (!r.rows.length) doc.fillColor("#64748B").fontSize(10).text("No data for these dates.", 36, doc.y + 8);
  doc.fontSize(8).fillColor("#94A3B8").text(`Made on ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`, 36, doc.page.height - 30, { lineBreak: false });
  doc.end();
  const buf = await done;
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${fileName(r, "pdf")}"` },
  });
}
