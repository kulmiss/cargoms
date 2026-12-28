import ExcelJS from "exceljs";
import { join } from "path";
import type { Prisma } from "@prisma/client";
import { formatDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { breathe } from "@/lib/lines";
import { SHIPMENT_STATUS } from "@/lib/status";

// The folder excel/ in the full backup file: simple lists that a person can open and read without the system.

type Cell = string | number | null | undefined;
type Column = { label: string; width: number; money?: boolean };
const PAGE = 500;

/** Writes one list, page by page: a list with 100,000 rows never has to fit in the memory. */
async function writeList<T extends { id: string }>(
  file: string,
  title: string,
  columns: Column[],
  page: (after: string | undefined) => Promise<T[]>,
  row: (r: T) => Cell[],
) {
  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ filename: file, useStyles: true });
  const ws = wb.addWorksheet(title, { views: [{ state: "frozen", ySplit: 1 }] });
  columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = c.width;
    if (c.money) col.numFmt = "#,##0.00";
  });
  const head = ws.addRow(columns.map((c) => c.label));
  head.font = { bold: true };
  head.commit();
  for (let after: string | undefined; ;) {
    const rows = await page(after);
    for (const r of rows) ws.addRow(row(r)).commit();
    await breathe();
    if (rows.length < PAGE) break;
    after = rows[rows.length - 1].id;
  }
  ws.commit();
  await wb.commit();
}

const from = (after: string | undefined) => ({
  take: PAGE,
  orderBy: { id: "asc" as const },
  ...(after ? { cursor: { id: after }, skip: 1 } : {}),
});
const money = (d: Prisma.Decimal) => Number(d);

/** shipments.xlsx, customers.xlsx and payments.xlsx. Times are in the time zone of the person who asked. */
export async function writeExcelLists(dir: string, timeZone: string) {
  const when = (d: Date | null) => (d ? formatDate(d, { timeZone, time: true }) : "");
  await writeList(
    join(/*turbopackIgnore: true*/ dir, "shipments.xlsx"),
    "Shipments",
    [
      { label: "Code", width: 16 },
      { label: "Saved on", width: 20 },
      { label: "Status", width: 18 },
      { label: "From", width: 22 },
      { label: "To", width: 22 },
      { label: "Sender", width: 24 },
      { label: "Sender phone", width: 18 },
      { label: "Receiver", width: 24 },
      { label: "Receiver phone", width: 18 },
      { label: "Boxes", width: 8 },
      { label: "Total", width: 14, money: true },
      { label: "Money", width: 8 },
      { label: "Paid", width: 8 },
      { label: "Picked up on", width: 20 },
    ],
    (after) =>
      db.shipment.findMany({
        ...from(after),
        include: {
          originBranch: { select: { name: true } },
          destBranch: { select: { name: true } },
          sender: { select: { name: true, phone: true } },
          receiver: { select: { name: true, phone: true } },
          _count: { select: { boxes: true } },
        },
      }),
    (s) => [
      s.code,
      when(s.createdAt),
      SHIPMENT_STATUS[s.status]?.label ?? s.status,
      s.originBranch.name,
      s.destBranch.name,
      s.senderName || s.sender.name,
      s.sender.phone,
      s.receiverName || s.receiver.name,
      s.receiver.phone,
      s._count.boxes,
      money(s.total),
      s.currency,
      s.paid ? "Yes" : "No",
      when(s.pickedUpAt),
    ],
  );
  await writeList(
    join(/*turbopackIgnore: true*/ dir, "customers.xlsx"),
    "Customers",
    [
      { label: "Name", width: 28 },
      { label: "Phone", width: 18 },
      { label: "First seen on", width: 20 },
      { label: "Items sent", width: 12 },
      { label: "Items received", width: 14 },
    ],
    (after) =>
      db.customer.findMany({ ...from(after), include: { _count: { select: { sent: true, received: true } } } }),
    (c) => [c.name, c.phone, when(c.createdAt), c._count.sent, c._count.received],
  );
  // Payments have no branch link in the database, only the number of the branch.
  const branches = new Map((await db.branch.findMany({ select: { id: true, name: true } })).map((b) => [b.id, b.name]));
  await writeList(
    join(/*turbopackIgnore: true*/ dir, "payments.xlsx"),
    "Payments",
    [
      { label: "Shipment", width: 16 },
      { label: "Paid on", width: 20 },
      { label: "Branch", width: 22 },
      { label: "Worker", width: 22 },
      { label: "Amount (minus = given back)", width: 26, money: true },
      { label: "Money", width: 8 },
      { label: "How", width: 18 },
    ],
    (after) =>
      db.payment.findMany({
        ...from(after),
        include: { shipment: { select: { code: true } }, paymentType: { select: { name: true } } },
      }),
    (p) => [
      p.shipment.code,
      when(p.at),
      branches.get(p.branchId) ?? "",
      p.userName,
      money(p.amount),
      p.currency,
      p.paymentType.name,
    ],
  );
}
