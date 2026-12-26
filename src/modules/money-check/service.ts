import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import type { CurrentUser } from "@/lib/auth";
import { dayKey } from "@/lib/dates";
import { round2, toNum } from "@/lib/money";
import { localDayStart } from "@/modules/reports/service";

export type Line = {
  userId: string;
  userName: string;
  paymentTypeId: string;
  typeName: string;
  kind: string;
  currency: string;
  expected: number;
  count: number;
  counted: number | null;
  proofs: { url: string; code: string; amount: number }[];
};

export async function resolveBranch(user: CurrentUser, branchId?: string | null) {
  const id = user.allBranches ? branchId || user.branchId : user.branchId;
  if (!id) fail(400, "Please pick a branch.");
  const b = await db.branch.findUnique({ where: { id: id! }, include: { city: { include: { country: true } } } });
  if (!b) fail(404, "Branch not found.");
  return b!;
}

/**
 * One change of a day at a time. Two managers can count the same day: each one reads the newest numbers, changes
 * them, and only then the other one can start.
 */
export function changeDay<T>(branchId: string, day: string, job: (tx: Prisma.TransactionClient) => Promise<T>) {
  return db.$transaction(async (tx) => {
    // Not "upsert": two of them at the same moment can both try to make the row, and one fails.
    await tx.moneyCheck.createMany({ data: [{ branchId, dayKey: day }], skipDuplicates: true });
    await tx.$executeRaw`SELECT id FROM "MoneyCheck" WHERE "branchId" = ${branchId} AND "dayKey" = ${day} FOR UPDATE`;
    return job(tx);
  });
}

/** What the branch should have for one day: per worker, per payment type, per money type. */
export async function buildDay(branchId: string, day: string, from: Prisma.TransactionClient = db) {
  const [payments, check] = await Promise.all([
    from.payment.findMany({
      where: { branchId, dayKey: day },
      include: { paymentType: true, shipment: { select: { code: true } } },
      orderBy: { at: "asc" },
    }),
    from.moneyCheck.findUnique({ where: { branchId_dayKey: { branchId, dayKey: day } } }),
  ]);
  const saved = new Map<string, number | null>(
    ((check?.lines as Line[] | undefined) ?? []).map((l) => [
      `${l.userId}|${l.paymentTypeId}|${l.currency}`,
      l.counted,
    ]),
  );
  const confirmedAt = check?.status === "CONFIRMED" ? check.confirmedAt : null;
  const confirmedIds =
    check?.status === "CONFIRMED" && Array.isArray(check.paymentIds) ? new Set(check.paymentIds as string[]) : null;
  const map = new Map<string, Line>();
  const late: typeof payments = [];
  for (const p of payments) {
    // After the day is confirmed, a payment that is not in the confirmed numbers is "late". Before, only the
    // time was compared, so a payment saved in the same moment as the confirm was in neither list (lost).
    if (confirmedIds ? !confirmedIds.has(p.id) : confirmedAt && p.at > confirmedAt) {
      late.push(p);
      continue;
    }
    const k = `${p.userId}|${p.paymentTypeId}|${p.currency}`;
    const l = map.get(k) ?? {
      userId: p.userId,
      userName: p.userName,
      paymentTypeId: p.paymentTypeId,
      typeName: p.paymentType.name,
      kind: p.paymentType.kind,
      currency: p.currency,
      expected: 0,
      count: 0,
      counted: saved.get(k) ?? null,
      proofs: [],
    };
    l.expected = round2(l.expected + toNum(p.amount));
    l.count++;
    if (p.proofUrl) l.proofs.push({ url: p.proofUrl, code: p.shipment.code, amount: toNum(p.amount) });
    map.set(k, l);
  }
  // A confirmed day shows exactly what was confirmed.
  const lines =
    check?.status === "CONFIRMED"
      ? (check.lines as Line[])
      : [...map.values()].sort((a, b) => a.userName.localeCompare(b.userName) || a.kind.localeCompare(b.kind));
  return {
    check,
    lines,
    /** The payments counted in the lines (saved with the confirm). */
    paymentIds: payments.filter((p) => !late.includes(p)).map((p) => p.id),
    late: late.map((p) => ({
      id: p.id,
      code: p.shipment.code,
      amount: toNum(p.amount),
      currency: p.currency,
      type: p.paymentType.name,
      userName: p.userName,
      at: p.at,
    })),
  };
}

/** Are the counted amounts on the screen still the ones of now? (Not sent = not checked, like a page from before an update.) */
export function sameCounted(
  seen: (Pick<Line, "userId" | "paymentTypeId" | "currency"> & { counted?: number | null })[],
  now: Line[],
) {
  return seen.every((s) => {
    const l = now.find(
      (x) => x.userId === s.userId && x.paymentTypeId === s.paymentTypeId && x.currency === s.currency,
    );
    return s.counted == null || l?.counted === s.counted;
  });
}

/** Are the "should be" amounts on the screen still the ones of now? */
export function sameExpected(
  seen: Pick<Line, "userId" | "paymentTypeId" | "currency" | "expected">[],
  now: Pick<Line, "userId" | "paymentTypeId" | "currency" | "expected">[],
) {
  const list = (ls: typeof seen) =>
    ls.map((l) => `${l.userId}|${l.paymentTypeId}|${l.currency}|${round2(l.expected)}`).sort();
  return list(seen).join() === list(now).join();
}

export function totals(lines: Line[]) {
  const t = new Map<
    string,
    { typeName: string; kind: string; currency: string; expected: number; counted: number; diff: number }
  >();
  for (const l of lines) {
    const k = `${l.paymentTypeId}|${l.currency}`;
    const x = t.get(k) ?? {
      typeName: l.typeName,
      kind: l.kind,
      currency: l.currency,
      expected: 0,
      counted: 0,
      diff: 0,
    };
    x.expected = round2(x.expected + l.expected);
    x.counted = round2(x.counted + (l.counted ?? 0));
    x.diff = round2(x.counted - x.expected);
    t.set(k, x);
  }
  return [...t.values()];
}

/**
 * What is not right, in words. A worker who has 100 too much and one who has 100 too little are a difference too:
 * before, only the total was looked at, so the day looked fine.
 */
export function differences(lines: Line[]) {
  const sign = (n: number) => `${n > 0 ? "+" : ""}${n}`;
  return totals(lines).flatMap((t, i) => {
    const key = [...new Set(lines.map((l) => `${l.paymentTypeId}|${l.currency}`))][i];
    const wrong = lines
      .filter((l) => `${l.paymentTypeId}|${l.currency}` === key)
      .map((l) => ({ name: l.userName, diff: round2((l.counted ?? 0) - l.expected) }))
      .filter((l) => l.diff !== 0);
    if (!wrong.length) return [];
    if (t.diff !== 0) return [`${t.typeName} ${t.currency}: ${sign(t.diff)}`];
    return [
      `${t.typeName} ${t.currency}: the total is right, but ${wrong.map((w) => `${w.name} ${sign(w.diff)}`).join(", ")}`,
    ];
  });
}

/** Loyalty discounts given in a branch on one day (shipments saved that day, not cancelled). Only to show: no money moves. */
export async function loyaltyOnDay(branchId: string, day: string, tz: string) {
  const start = localDayStart(day, tz);
  const rows = await db.shipment.groupBy({
    by: ["currency"],
    where: {
      originBranchId: branchId,
      createdAt: { gte: start, lt: new Date(start.getTime() + 864e5) },
      loyaltyUsed: true,
      status: { not: "CANCELLED" },
    },
    _sum: { loyaltyDiscount: true },
    _count: { _all: true },
  });
  return rows.map((r) => ({
    currency: r.currency,
    count: r._count._all,
    amount: round2(toNum(r._sum.loyaltyDiscount)),
  }));
}

export function today(tz: string) {
  return dayKey(new Date(), tz);
}

/** A real day (YYYY-MM-DD) that is today or before. A day that has not come yet cannot be counted or locked. */
export function checkDay(day: string, tz: string) {
  const d = new Date(day + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== day)
    fail(400, "Bad date. Please use a real day, like 2026-12-15.");
  if (day > today(tz)) fail(400, "This day has not come yet. You can only check today or a day before.");
  return day;
}
