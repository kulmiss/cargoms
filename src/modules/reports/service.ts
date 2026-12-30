import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import type { CurrentUser } from "@/lib/auth";
import { dayKey, localDayStart, monthOf, moveDay, wholeMonths } from "@/lib/dates";
import { round2, toNum } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { many } from "@/lib/plural";

export type ReportColumn = { key: string; label: string; type?: "text" | "number" | "money" };
/** One cell of a report: text, a number, or empty. "_total" rows are the total lines at the end. */
export type ReportValue = string | number | boolean | null | undefined;
export type ReportRow = Record<string, ReportValue>;
export type Report = {
  type: string;
  title: string;
  note: string;
  /** Something that makes the numbers wrong. Shown in yellow above the table. */
  warning?: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  from: string;
  to: string;
  branchName: string;
  /** This report shows how things are now. The dates are not used, so they are not shown. */
  noDates?: boolean;
  today: string;
};

export const REPORT_TYPES = [
  { key: "money", label: "Money per branch", note: "Money taken in each branch. Refunds are taken away." },
  {
    key: "branch_money",
    label: "Branch money left",
    note: "Money taken in, minus costs, minus cash taken to the bank.",
    feature: "money_out",
  },
  { key: "items", label: "Items per branch", note: "Items sent from and received in each branch." },
  { key: "workers", label: "Workers", note: "Items saved and money taken by each worker." },
  { key: "not_picked_up", label: "Not picked up", note: "Items that are ready but nobody came to take them." },
  { key: "profit", label: "Profit per route", note: "Money from items minus airline cost, for each route." },
  {
    key: "loyalty",
    label: "Loyalty discounts",
    note: "Every loyalty discount given or removed, in the sending branch. Cancelled shipments are not here.",
  },
  {
    key: "vat",
    label: "VAT for each month",
    note: "VAT of the items saved in each month, in the sending country. Whole months are always counted. Money given back, and cancelled or returned items nobody paid, are taken away.",
  },
  {
    key: "damage",
    label: "Damage",
    note: "Damage reports in each branch (the branch of the worker who reported it), and what was decided.",
    feature: "damage",
  },
] as const;
export type ReportType = (typeof REPORT_TYPES)[number]["key"];

export type ReportInput = { type: string; from?: string | null; to?: string | null; branchId?: string | null };

/** For SQL with "Shipment" s: p.paid = the money we have for the item, p.back = some money was given back. */
const PAID = Prisma.sql`CROSS JOIN LATERAL (
  SELECT coalesce(sum(amount), 0) AS paid, coalesce(bool_or(amount < 0), false) AS back
  FROM "Payment" WHERE "shipmentId" = s.id
) p`;
/**
 * The part of the price that counts. Normal item: all of it, also when it is not paid yet. Money was given back, or
 * the item ended without a delivery: only the money that was kept. Needs PAID.
 */
const KEPT_PART = Prisma.sql`CASE
  WHEN s.status NOT IN ('CANCELLED', 'RETURNED') AND NOT p.back THEN 1
  WHEN s.total = 0 THEN 0
  ELSE least(1, greatest(0, p.paid) / s.total) END`;

export async function resolveRange(user: CurrentUser, input: ReportInput) {
  const tz = user.timeZone;
  const today = dayKey(new Date(), tz);
  // A day must be real (2026-02-30 or 2026-13-45 are not). A wrong day gives a clear message, not a crash.
  const isKey = (s?: string | null) => {
    if (!s) return false;
    const d = new Date(s + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s || s < "2000-01-01")
      fail(400, "Bad date. Please use a real day, like 2026-12-15.");
    return true;
  };
  const to = isKey(input.to) ? input.to! : today;
  // Only the last day is given: the 30 days before it. (Before: 30 days before today, also for an older last day.)
  const from = isKey(input.from) ? input.from! : moveDay(to, -29);
  const [a, b] = from <= to ? [from, to] : [to, from];
  const branchId = user.allBranches ? input.branchId || null : (user.branchId ?? "__none__");
  const start = localDayStart(a, tz);
  const end = localDayStart(moveDay(b, 1), tz);
  return { from: a, to: b, start, end, branchId, tz };
}

/**
 * The name of a branch in a report. Two cities can both have a branch "Main". Then the city is behind the name.
 * Before, nobody could see which "Main" it was, and the email report put the money of both together.
 */
function branchNames(branches: { id: string; name: string; city: { name: string } }[]) {
  const low = (s: string) => s.trim().toLowerCase();
  return (id: string) => {
    const b = branches.find((x) => x.id === id);
    if (!b) return "-";
    const twin = branches.some((x) => x.id !== b.id && low(x.name) === low(b.name));
    return twin ? `${b.name} (${b.city.name})` : b.name;
  };
}

export async function buildReport(user: CurrentUser, input: ReportInput): Promise<Report> {
  const r = await resolveRange(user, input);
  const meta = REPORT_TYPES.find((t) => t.key === input.type);
  if (!meta) throw new Error("bad type");
  const branches = await db.branch.findMany({
    select: { id: true, name: true, cityId: true, city: { select: { name: true } } },
    orderBy: { name: "asc" },
  });
  const bName = branchNames(branches);
  const base = {
    type: meta.key,
    title: meta.label,
    note: meta.note,
    from: r.from,
    to: r.to,
    branchName: r.branchId ? bName(r.branchId) : "All branches",
    today: dayKey(new Date(), r.tz),
  };
  const inRange = { gte: r.start, lt: r.end };

  if (meta.key === "money") {
    const rows = await db.payment.groupBy({
      by: ["branchId", "currency", "paymentTypeId"],
      where: { dayKey: { gte: r.from, lte: r.to }, ...(r.branchId ? { branchId: r.branchId } : {}) },
      _sum: { amount: true },
      _count: true,
    });
    const refunds = await db.payment.groupBy({
      by: ["branchId", "currency", "paymentTypeId"],
      where: { dayKey: { gte: r.from, lte: r.to }, amount: { lt: 0 }, ...(r.branchId ? { branchId: r.branchId } : {}) },
      _sum: { amount: true },
    });
    const types = await db.paymentType.findMany({ select: { id: true, name: true } });
    const out = rows
      .map((x) => {
        const ref = refunds.find(
          (f) => f.branchId === x.branchId && f.currency === x.currency && f.paymentTypeId === x.paymentTypeId,
        );
        const net = round2(toNum(x._sum.amount));
        const back = round2(-toNum(ref?._sum.amount));
        return {
          branch: bName(x.branchId),
          payType: types.find((t) => t.id === x.paymentTypeId)?.name ?? "-",
          currency: x.currency,
          count: x._count,
          taken: round2(net + back),
          refunds: back,
          net,
        };
      })
      .sort((a, b) => a.branch.localeCompare(b.branch) || a.currency.localeCompare(b.currency));
    return {
      ...base,
      columns: [
        { key: "branch", label: "Branch" },
        { key: "payType", label: "Payment type" },
        { key: "currency", label: "Currency" },
        { key: "count", label: "Payments", type: "number" },
        { key: "taken", label: "Money taken", type: "money" },
        { key: "refunds", label: "Refunds", type: "money" },
        { key: "net", label: "Total", type: "money" },
      ],
      rows: withTotals(out, ["count", "taken", "refunds", "net"], "currency"),
    };
  }

  if (meta.key === "branch_money") {
    const where = { dayKey: { gte: r.from, lte: r.to }, ...(r.branchId ? { branchId: r.branchId } : {}) };
    const [taken, out, types] = await Promise.all([
      db.payment.groupBy({ by: ["branchId", "currency", "paymentTypeId"], where, _sum: { amount: true } }),
      db.moneyOut.groupBy({
        by: ["branchId", "currency", "paymentTypeId", "kind"],
        where: { ...where, removedAt: null },
        _sum: { amount: true },
      }),
      db.paymentType.findMany({ select: { id: true, name: true } }),
    ]);
    const lines = new Map<
      string,
      { branch: string; currency: string; payType: string; taken: number; cost: number; bank: number }
    >();
    const line = (x: { branchId: string; currency: string; paymentTypeId: string }) => {
      const k = `${x.branchId}|${x.currency}|${x.paymentTypeId}`;
      const l = lines.get(k) ?? {
        branch: bName(x.branchId),
        currency: x.currency,
        payType: types.find((t) => t.id === x.paymentTypeId)?.name ?? "-",
        taken: 0,
        cost: 0,
        bank: 0,
      };
      lines.set(k, l);
      return l;
    };
    for (const x of taken) line(x).taken = round2(toNum(x._sum.amount));
    for (const x of out) line(x)[x.kind === "BANK" ? "bank" : "cost"] = round2(toNum(x._sum.amount));
    const rows = [...lines.values()]
      .map((l) => ({ ...l, left: round2(l.taken - l.cost - l.bank) }))
      .sort(
        (a, b) =>
          a.branch.localeCompare(b.branch) ||
          a.currency.localeCompare(b.currency) ||
          a.payType.localeCompare(b.payType),
      );
    return {
      ...base,
      note: `${meta.note} Refunds are taken away. Only the days you picked are counted.`,
      columns: [
        { key: "branch", label: "Branch" },
        { key: "payType", label: "Payment type" },
        { key: "currency", label: "Currency" },
        { key: "taken", label: "Money taken", type: "money" },
        { key: "cost", label: "Costs", type: "money" },
        { key: "bank", label: "To the bank", type: "money" },
        { key: "left", label: "Left", type: "money" },
      ],
      rows: withTotals(rows, ["taken", "cost", "bank", "left"], "currency"),
    };
  }

  if (meta.key === "items") {
    const bf = r.branchId
      ? Prisma.sql`AND (s."originBranchId" = ${r.branchId} OR s."destBranchId" = ${r.branchId})`
      : Prisma.empty;
    // force_custom_plan: the database plans this query for the real dates. A plan made without the dates was 2 times slower.
    // A trip back is not a new item, so it is not in "Items sent" (the same as on Home and in the workers report).
    // Speed: items and boxes are counted in 2 simple searches. One search with "count(DISTINCT ...)" had to sort every
    // box of the year (about 3 times slower with 100,000 items). The numbers are the same.
    const [, counts, boxRows] = await db.$transaction([
      db.$executeRaw`SET LOCAL plan_cache_mode = force_custom_plan`,
      db.$queryRaw<{ b: string; n: bigint; cancelled: bigint }[]>`
      SELECT s."originBranchId" AS b, count(*) FILTER (WHERE s.status <> 'CANCELLED') AS n,
        count(*) FILTER (WHERE s.status = 'CANCELLED') AS cancelled
      FROM "Shipment" s WHERE s."createdAt" >= ${r.start} AND s."createdAt" < ${r.end} AND s."returnOfId" IS NULL ${bf} GROUP BY 1`,
      db.$queryRaw<{ b: string; boxes: bigint; kg: number | null }[]>`
      SELECT s."originBranchId" AS b, count(x.id) AS boxes, sum(x."weightKg")::float AS kg
      FROM "Shipment" s JOIN "Box" x ON x."shipmentId" = s.id
      WHERE s."createdAt" >= ${r.start} AND s."createdAt" < ${r.end} AND s.status <> 'CANCELLED' AND s."returnOfId" IS NULL ${bf} GROUP BY 1`,
    ]);
    const sent = counts.map((c) => {
      const x = boxRows.find((y) => y.b === c.b);
      return { b: c.b, n: c.n, cancelled: c.cancelled, boxes: x?.boxes ?? 0n, kg: x?.kg ?? null };
    });
    const [arrived, picked] = await Promise.all([
      db.shipment.groupBy({
        by: ["destBranchId"],
        where: { readyAt: inRange, ...(r.branchId ? { destBranchId: r.branchId } : {}) },
        _count: true,
      }),
      db.shipment.groupBy({
        by: ["destBranchId"],
        where: { pickedUpAt: inRange, ...(r.branchId ? { destBranchId: r.branchId } : {}) },
        _count: true,
      }),
    ]);
    const ids = new Set([
      ...sent.map((s) => s.b),
      ...arrived.map((a) => a.destBranchId),
      ...picked.map((p) => p.destBranchId),
    ]);
    if (r.branchId) for (const id of [...ids]) if (id !== r.branchId) ids.delete(id);
    const out = [...ids]
      .map((id) => {
        const s = sent.find((x) => x.b === id);
        return {
          branch: bName(id),
          sent: Number(s?.n ?? 0),
          boxes: Number(s?.boxes ?? 0),
          kg: round2(s?.kg ?? 0),
          cancelled: Number(s?.cancelled ?? 0),
          arrived: arrived.find((a) => a.destBranchId === id)?._count ?? 0,
          picked: picked.find((p) => p.destBranchId === id)?._count ?? 0,
        };
      })
      .sort((a, b) => a.branch.localeCompare(b.branch));
    return {
      ...base,
      columns: [
        { key: "branch", label: "Branch" },
        { key: "sent", label: "Items sent", type: "number" },
        { key: "boxes", label: "Boxes", type: "number" },
        { key: "kg", label: "Weight (kg)", type: "number" },
        { key: "cancelled", label: "Cancelled", type: "number" },
        { key: "arrived", label: "Items arrived", type: "number" },
        { key: "picked", label: "Picked up", type: "number" },
      ],
      rows: withTotals(out, ["sent", "boxes", "kg", "cancelled", "arrived", "picked"]),
    };
  }

  if (meta.key === "workers") {
    const [items, money, users] = await Promise.all([
      db.shipment.groupBy({
        by: ["createdById"],
        where: {
          createdAt: inRange,
          status: { not: "CANCELLED" },
          returnOfId: null, // a trip back is made by the system, not saved by a worker
          ...(r.branchId ? { originBranchId: r.branchId } : {}),
        },
        _count: true,
      }),
      db.payment.groupBy({
        by: ["userId", "currency"],
        where: { dayKey: { gte: r.from, lte: r.to }, ...(r.branchId ? { branchId: r.branchId } : {}) },
        _sum: { amount: true },
        _count: true,
      }),
      db.user.findMany({ select: { id: true, name: true, branchId: true } }),
    ]);
    const ids = new Set([...items.map((i) => i.createdById), ...money.map((m) => m.userId)]);
    const out: {
      worker: string;
      branch: string;
      items: number;
      currency: string;
      payments: number;
      money: number | null;
    }[] = [];
    for (const id of ids) {
      const u = users.find((x) => x.id === id);
      const ms = money.filter((m) => m.userId === id);
      const n = items.find((i) => i.createdById === id)?._count ?? 0;
      if (!ms.length)
        out.push({
          worker: u?.name ?? "-",
          branch: u?.branchId ? bName(u.branchId) : "-",
          items: n,
          currency: "",
          payments: 0,
          money: null,
        });
      ms.forEach((m, i) =>
        out.push({
          worker: u?.name ?? "-",
          branch: u?.branchId ? bName(u.branchId) : "-",
          items: i === 0 ? n : 0,
          currency: m.currency,
          payments: m._count,
          money: round2(toNum(m._sum.amount)),
        }),
      );
    }
    out.sort((a, b) => a.branch.localeCompare(b.branch) || a.worker.localeCompare(b.worker));
    return {
      ...base,
      columns: [
        { key: "worker", label: "Worker" },
        { key: "branch", label: "Branch" },
        { key: "items", label: "Items saved", type: "number" },
        { key: "currency", label: "Currency" },
        { key: "payments", label: "Payments", type: "number" },
        { key: "money", label: "Money taken", type: "money" },
      ],
      rows: out,
    };
  }

  if (meta.key === "not_picked_up") {
    const s = await getSettings();
    const limit = new Date(Date.now() - s.notPickedUpDays * 864e5);
    const list = await db.shipment.findMany({
      where: {
        status: "READY",
        OR: [{ notPickedUpAt: { not: null } }, { readyAt: { lt: limit } }],
        ...(r.branchId ? { destBranchId: r.branchId } : {}),
      },
      select: {
        code: true,
        destBranchId: true,
        readyAt: true,
        total: true,
        currency: true,
        paid: true,
        decision: true,
        receiverName: true,
        receiver: { select: { name: true, phone: true } },
      },
      orderBy: { readyAt: "asc" },
      take: 5000,
    });
    const rows = list.map((x) => ({
      code: x.code,
      branch: bName(x.destBranchId),
      receiver: x.receiverName || x.receiver.name,
      phone: x.receiver.phone,
      readyOn: x.readyAt ? dayKey(x.readyAt, r.tz) : "-",
      days: x.readyAt ? Math.floor((Date.now() - x.readyAt.getTime()) / 864e5) : 0,
      currency: x.currency,
      total: round2(toNum(x.total)),
      paid: x.paid ? "Yes" : "No",
      decision: x.decision === "RETURN" ? "Send back" : x.decision === "KEEP" ? "Keep" : "Waiting",
    }));
    return {
      ...base,
      note: `${meta.note} After ${s.notPickedUpDays} days. This list is for now: the dates above are not used.${list.length === 5000 ? " Only the oldest 5,000 are shown." : ""}`,
      noDates: true,
      columns: [
        { key: "code", label: "Code" },
        { key: "branch", label: "Branch" },
        { key: "receiver", label: "Receiver" },
        { key: "phone", label: "Phone" },
        { key: "readyOn", label: "Ready on" },
        { key: "days", label: "Days waiting", type: "number" },
        { key: "currency", label: "Currency" },
        { key: "total", label: "Price", type: "money" },
        { key: "paid", label: "Paid" },
        { key: "decision", label: "Decision" },
      ],
      rows,
    };
  }

  if (meta.key === "damage") {
    // Counted in the database (one row per branch, answer and money type), not row by row: fast with many reports.
    const list = await db.$queryRaw<
      {
        branchId: string;
        status: string;
        decision: string | null;
        currency: string | null;
        n: number;
        boxes: number;
        amount: Prisma.Decimal | null;
      }[]
    >`
      SELECT "branchId", status, decision, currency, count(*)::int AS n, coalesce(sum(cardinality("boxNumbers")), 0)::int AS boxes, sum(amount) AS amount
      FROM "DamageReport"
      WHERE "createdAt" >= ${r.start} AND "createdAt" < ${r.end} ${r.branchId ? Prisma.sql`AND "branchId" = ${r.branchId}` : Prisma.empty}
      GROUP BY 1, 2, 3, 4`;
    const map = new Map<
      string,
      {
        branch: string;
        reports: number;
        boxes: number;
        waiting: number;
        pay: number;
        fix: number;
        nothing: number;
        money: Map<string, number>;
      }
    >();
    for (const d of list) {
      const row = map.get(d.branchId) ?? {
        branch: bName(d.branchId),
        reports: 0,
        boxes: 0,
        waiting: 0,
        pay: 0,
        fix: 0,
        nothing: 0,
        money: new Map<string, number>(),
      };
      row.reports += d.n;
      row.boxes += d.boxes;
      if (d.status === "WAITING") row.waiting += d.n;
      else if (d.decision === "PAY") row.pay += d.n;
      else if (d.decision === "FIX") row.fix += d.n;
      else row.nothing += d.n;
      if (d.decision === "PAY" && d.amount != null && d.currency)
        row.money.set(d.currency, round2((row.money.get(d.currency) ?? 0) + toNum(d.amount)));
      map.set(d.branchId, row);
    }
    const rows = [...map.values()]
      .sort((a, b) => b.reports - a.reports || a.branch.localeCompare(b.branch))
      .map(({ money, ...x }) => ({
        ...x,
        money:
          [...money].map(([c, n]) => `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${c}`).join(", ") ||
          "-",
      }));
    return {
      ...base,
      columns: [
        { key: "branch", label: "Branch" },
        { key: "reports", label: "Reports", type: "number" },
        { key: "boxes", label: "Boxes", type: "number" },
        { key: "waiting", label: "Waiting for an answer", type: "number" },
        { key: "pay", label: "Pay the customer", type: "number" },
        { key: "fix", label: "Fix it", type: "number" },
        { key: "nothing", label: "No action", type: "number" },
        { key: "money", label: "Money to pay customers" },
      ],
      rows: withTotals(rows, ["reports", "boxes", "waiting", "pay", "fix", "nothing"]),
    };
  }

  if (meta.key === "loyalty") {
    const list = await db.shipment.findMany({
      where: {
        createdAt: inRange,
        status: { not: "CANCELLED" },
        OR: [{ loyaltyUsed: true }, { loyaltyRemoved: { not: null } }],
        ...(r.branchId ? { originBranchId: r.branchId } : {}),
      },
      select: {
        code: true,
        createdAt: true,
        originBranchId: true,
        senderName: true,
        sender: { select: { name: true } },
        loyaltyNo: true,
        loyaltyLevel: true,
        loyaltyPercent: true,
        loyaltyUsed: true,
        loyaltyRemoved: true,
        loyaltyRemovedBy: true,
        currency: true,
        subtotal: true,
        loyaltyDiscount: true,
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 5000,
    });
    const rows = list.map((x) => ({
      day: dayKey(x.createdAt, r.tz),
      code: x.code,
      branch: bName(x.originBranchId),
      sender: x.senderName || x.sender.name,
      no: x.loyaltyNo ?? 0,
      level: x.loyaltyLevel ?? "-",
      percent: x.loyaltyUsed ? `${x.loyaltyPercent}%` : "0% (removed)",
      currency: x.currency,
      price: round2(toNum(x.subtotal)),
      discount: round2(toNum(x.loyaltyDiscount)),
      given: x.loyaltyUsed ? 1 : 0,
      removed: x.loyaltyRemoved ? 1 : 0,
      why: x.loyaltyRemoved ? `${x.loyaltyRemovedBy ?? ""}: ${x.loyaltyRemoved}` : "",
    }));
    return {
      ...base,
      note: list.length === 5000 ? `${meta.note} Only the first 5,000 are shown. Pick fewer days.` : meta.note,
      columns: [
        { key: "day", label: "Day" },
        { key: "code", label: "Code" },
        { key: "branch", label: "Branch" },
        { key: "sender", label: "Sender" },
        { key: "no", label: "Shipment no.", type: "number" },
        { key: "level", label: "Level" },
        { key: "percent", label: "Discount %" },
        { key: "currency", label: "Currency" },
        { key: "price", label: "Price", type: "money" },
        { key: "discount", label: "Loyalty discount", type: "money" },
        { key: "given", label: "Given", type: "number" },
        { key: "removed", label: "Removed", type: "number" },
        { key: "why", label: "Why removed" },
      ],
      rows: withTotals(rows, ["price", "discount", "given", "removed"], "currency"),
    };
  }

  if (meta.key === "vat") {
    const { calendar } = await getSettings();
    // Whole months: with "Last 30 days" half of a month would be missing, and the accountant would not see it.
    // Not later than this month: no item is saved in the future.
    const last = r.to < base.today ? r.to : base.today;
    const { from, to } = wholeMonths(r.from < last ? r.from : last, last, calendar);
    const start = localDayStart(from, r.tz);
    const end = localDayStart(moveDay(to, 1), r.tz);
    const list = await db.$queryRaw<
      { day: string; country: string; currency: string; percent: number; n: number; vat: number; total: number }[]
    >`
      SELECT x.day, x.country, x.currency, x.percent, count(*)::int AS n,
        sum(round(x.vat * x.part, 2))::float AS vat, sum(round(x.total * x.part, 2))::float AS total
      FROM (
        SELECT to_char((s."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${r.tz}, 'YYYY-MM-DD') AS day, c.name AS country,
          s.currency, s."vatPercent"::float AS percent, s.vat, s.total,
          ${KEPT_PART} AS part
        FROM "Shipment" s
        JOIN "City" ci ON ci.id = s."fromCityId"
        JOIN "Country" c ON c.id = ci."countryId"
        ${PAID}
        WHERE s."createdAt" >= ${start} AND s."createdAt" < ${end} AND s.vat > 0
          ${r.branchId ? Prisma.sql`AND s."originBranchId" = ${r.branchId}` : Prisma.empty}
      ) x
      WHERE x.part > 0 GROUP BY 1, 2, 3, 4`;
    const lines = new Map<
      string,
      {
        month: string;
        sort: number;
        country: string;
        percent: string;
        currency: string;
        items: number;
        net: number;
        vat: number;
        total: number;
      }
    >();
    for (const x of list) {
      const m = monthOf(x.day, calendar);
      const k = `${m.sort}|${x.country}|${x.percent}|${x.currency}`;
      const l = lines.get(k) ?? {
        month: m.name,
        sort: m.sort,
        country: x.country,
        percent: `${x.percent}%`,
        currency: x.currency,
        items: 0,
        net: 0,
        vat: 0,
        total: 0,
      };
      l.items += x.n;
      l.vat = round2(l.vat + x.vat);
      l.total = round2(l.total + x.total);
      l.net = round2(l.total - l.vat);
      lines.set(k, l);
    }
    const rows = [...lines.values()]
      .sort((a, b) => a.sort - b.sort || a.country.localeCompare(b.country) || a.currency.localeCompare(b.currency))
      .map(({ sort: _, ...l }) => l);
    return {
      ...base,
      from,
      to,
      columns: [
        { key: "month", label: "Month" },
        { key: "country", label: "Country" },
        { key: "percent", label: "VAT %" },
        { key: "currency", label: "Currency" },
        { key: "items", label: "Items", type: "number" },
        { key: "net", label: "Price before VAT", type: "money" },
        { key: "vat", label: "VAT", type: "money" },
        { key: "total", label: "Price with VAT", type: "money" },
      ],
      rows: withTotals(rows, ["items", "net", "vat", "total"], "currency"),
    };
  }

  // profit per route
  const cities = await db.city.findMany({ select: { id: true, name: true } });
  const cName = (id: string) => cities.find((c) => c.id === id)?.name ?? "-";
  const branchCity = (id: string) => branches.find((b) => b.id === id)?.cityId ?? "";
  const [income, batches, noCost] = await Promise.all([
    // VAT is for the tax office, not income. A trip back is free and is not a new item.
    db.$queryRaw<{ fromCityId: string; toCityId: string; currency: string; n: number; income: number }[]>`
      SELECT x."fromCityId", x."toCityId", x.currency, count(*)::int AS n,
        sum(round(x.total * x.part, 2) - round(x.vat * x.part, 2))::float AS income
      FROM (
        SELECT s."fromCityId", s."toCityId", s.currency, s.status, s.total, s.vat, ${KEPT_PART} AS part
        FROM "Shipment" s
        ${PAID}
        WHERE s."createdAt" >= ${inRange.gte} AND s."createdAt" < ${inRange.lt} AND s."returnOfId" IS NULL
          ${r.branchId ? Prisma.sql`AND s."originBranchId" = ${r.branchId}` : Prisma.empty}
      ) x
      WHERE x.status <> 'CANCELLED' OR x.part > 0 GROUP BY 1, 2, 3`,
    db.batch.findMany({
      where: { createdAt: inRange, airlineCost: { not: null }, ...(r.branchId ? { branchId: r.branchId } : {}) },
      select: { branchId: true, toCityId: true, airlineCost: true, costCurrency: true },
    }),
    // Batches that already left, but nobody typed what the airline costs.
    db.batch.findMany({
      where: {
        createdAt: inRange,
        airlineCost: null,
        status: { not: "AT_BRANCH" },
        shipments: { some: {} },
        ...(r.branchId ? { branchId: r.branchId } : {}),
      },
      select: { code: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const few = noCost.slice(0, 5).map((b) => b.code);
  const warning = noCost.length
    ? `${noCost.length === 1 ? "1 flight batch has" : `${noCost.length} flight batches have`} no airline cost: ${few.join(", ")}${noCost.length > few.length ? ` and ${noCost.length - few.length} more` : ""}. So the profit here is too high. Open the batch and type the airline cost.`
    : undefined;
  const map = new Map<
    string,
    { route: string; currency: string; items: number; income: number; cost: number; batches: number }
  >();
  const key = (f: string, t: string, c: string) => `${f}|${t}|${c}`;
  for (const i of income)
    map.set(key(i.fromCityId, i.toCityId, i.currency), {
      route: `${cName(i.fromCityId)} → ${cName(i.toCityId)}`,
      currency: i.currency,
      items: i.n,
      income: round2(i.income),
      cost: 0,
      batches: 0,
    });
  for (const b of batches) {
    const k = key(branchCity(b.branchId), b.toCityId, b.costCurrency ?? "");
    const row = map.get(k) ?? {
      route: `${cName(branchCity(b.branchId))} → ${cName(b.toCityId)}`,
      currency: b.costCurrency ?? "",
      items: 0,
      income: 0,
      cost: 0,
      batches: 0,
    };
    row.cost = round2(row.cost + toNum(b.airlineCost));
    row.batches++;
    map.set(k, row);
  }
  const out = [...map.values()]
    .map((x) => ({ ...x, profit: round2(x.income - x.cost) }))
    .sort((a, b) => b.profit - a.profit);
  return {
    ...base,
    note:
      meta.note +
      " VAT is not counted as income. For a returned or cancelled item, only the money you kept counts. Airline cost comes from flight batches.",
    warning,
    columns: [
      { key: "route", label: "Route" },
      { key: "currency", label: "Currency" },
      { key: "items", label: "Items", type: "number" },
      { key: "batches", label: "Batches", type: "number" },
      { key: "income", label: "Money from items", type: "money" },
      { key: "cost", label: "Airline cost", type: "money" },
      { key: "profit", label: "Profit", type: "money" },
    ],
    rows: withTotals(out, ["items", "batches", "income", "cost", "profit"], "currency"),
  };
}

/** Adds total rows at the end (one per currency when split). */
function withTotals(rows: ReportRow[], sumKeys: string[], splitBy?: string) {
  if (!rows.length) return rows;
  const groups = splitBy ? [...new Set(rows.map((r) => r[splitBy]))] : [null];
  const totals = groups.map((g) => {
    const t: ReportRow = { _total: true };
    for (const k of sumKeys)
      t[k] = round2(rows.filter((r) => !splitBy || r[splitBy] === g).reduce((s, r) => s + (Number(r[k]) || 0), 0));
    if (splitBy) t[splitBy] = g;
    return t;
  });
  return [...rows, ...totals];
}

/* ---------------- Smart reports ---------------- */

export async function smartReport(user: CurrentUser, input: ReportInput) {
  const r = await resolveRange(user, input);
  const [cities, branches] = await Promise.all([
    db.city.findMany({ select: { id: true, name: true } }),
    db.branch.findMany({ select: { id: true, name: true, city: { select: { name: true } } } }),
  ]);
  const bName = branchNames(branches);
  const cName = (id: string) => cities.find((c) => c.id === id)?.name ?? "-";
  const bf = r.branchId
    ? Prisma.sql`AND ("originBranchId" = ${r.branchId} OR "destBranchId" = ${r.branchId})`
    : Prisma.empty;

  const [routes, slow, days, hours] = await Promise.all([
    db.$queryRaw<{ f: string; t: string; n: bigint }[]>`
      SELECT "fromCityId" AS f, "toCityId" AS t, count(*) AS n FROM "Shipment"
      WHERE "createdAt" >= ${r.start} AND "createdAt" < ${r.end} AND status <> 'CANCELLED' AND "returnOfId" IS NULL ${bf}
      GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 10`,
    db.$queryRaw<{ b: string; hours: number; n: bigint }[]>`
      SELECT "destBranchId" AS b, avg(extract(epoch FROM ("readyAt" - "createdAt")) / 3600)::float AS hours, count(*) AS n FROM "Shipment"
      WHERE "readyAt" >= ${r.start} AND "readyAt" < ${r.end} ${bf}
      GROUP BY 1 HAVING count(*) >= 3 ORDER BY 2 DESC`,
    db.$queryRaw<{ d: number; n: bigint }[]>`
      SELECT extract(isodow FROM ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${r.tz})::int AS d, count(*) AS n FROM "Shipment"
      WHERE "createdAt" >= ${r.start} AND "createdAt" < ${r.end} AND status <> 'CANCELLED' AND "returnOfId" IS NULL ${bf} GROUP BY 1`,
    db.$queryRaw<{ h: number; n: bigint }[]>`
      SELECT extract(hour FROM ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${r.tz})::int AS h, count(*) AS n FROM "Shipment"
      WHERE "createdAt" >= ${r.start} AND "createdAt" < ${r.end} AND status <> 'CANCELLED' AND "returnOfId" IS NULL ${bf} GROUP BY 1`,
  ]);
  const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const dayVals = dayNames.map((_, i) => Number(days.find((d) => d.d === i + 1)?.n ?? 0));
  const hourVals = Array.from({ length: 24 }, (_, h) => Number(hours.find((x) => x.h === h)?.n ?? 0));
  const best = dayVals.indexOf(Math.max(...dayVals));
  const quiet = dayVals.indexOf(Math.min(...dayVals));
  const busyHour = hourVals.indexOf(Math.max(...hourVals));
  const tips: string[] = [];
  if (routes[0])
    tips.push(
      `The busiest route is ${cName(routes[0].f)} → ${cName(routes[0].t)} with ${many(Number(routes[0].n), "item")}.`,
    );
  // Only with every day of the week in it, and a real difference. Before, "Today" said that another day is the quietest.
  if (r.to >= moveDay(r.from, 6) && dayVals[best] > dayVals[quiet])
    tips.push(`${dayNames[best]} is the busiest day. ${dayNames[quiet]} is the quietest day.`);
  if (hourVals.some((v) => v > 0))
    tips.push(`Most items are saved around ${String(busyHour).padStart(2, "0")}:00. Have enough workers at that time.`);
  if (slow[0])
    tips.push(`Items to ${bName(slow[0].b)} take the longest: about ${fmtHours(slow[0].hours)} from saving to ready.`);
  return {
    from: r.from,
    to: r.to,
    tips,
    routes: routes.map((x) => ({ route: `${cName(x.f)} → ${cName(x.t)}`, count: Number(x.n) })),
    slow: slow.map((x) => ({
      branch: bName(x.b),
      hours: round2(x.hours),
      count: Number(x.n),
    })),
    days: { labels: dayNames.map((d) => d.slice(0, 3)), values: dayVals },
    hours: { labels: hourVals.map((_, h) => String(h).padStart(2, "0")), values: hourVals },
  };
}

export function fmtHours(h: number) {
  if (h < 48) return many(Math.round(h), "hour");
  return many(Math.round(h / 24), "day");
}
