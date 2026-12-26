// "To do now" on Home: what waits for this person, the most important first.
// Only jobs this person may do, and only when there is something to do.
import { can, type CurrentUser } from "@/lib/auth";
import { dayKey, tzOffsetMinutes } from "@/lib/dates";
import { db } from "@/lib/db";
import { getFeatures } from "@/lib/features";
import { damageScope } from "@/modules/damage/service";

export type Todo = {
  key: "not_picked" | "money_past" | "requests" | "damage" | "batch" | "arrived" | "money_today" | "late";
  count: number;
  /** Names of the cities for "batch", or the day for "money_past". The screen makes the words. */
  names?: string[];
  day?: string;
};

/** From this hour on, Home asks to count the money of today. Before, more money still comes in. */
export const MONEY_HOUR = 16;
const MONEY_DAYS = 7; // older days are in "Past checks"

/** Days with payments that nobody confirmed yet (the oldest first), and the payments of today, late in the day. */
async function moneyDays(branchId: string, timeZone: string, now: Date) {
  const today = dayKey(now, timeZone);
  const first = dayKey(new Date(now.getTime() - MONEY_DAYS * 864e5), timeZone);
  const [paid, done] = await Promise.all([
    db.payment.groupBy({ by: ["dayKey"], where: { branchId, dayKey: { gte: first, lte: today } }, _count: true }),
    db.moneyCheck.findMany({
      where: { branchId, dayKey: { gte: first }, status: "CONFIRMED" },
      select: { dayKey: true },
    }),
  ]);
  const closed = new Set(done.map((d) => d.dayKey));
  const open = paid.filter((p) => !closed.has(p.dayKey)).sort((a, b) => a.dayKey.localeCompare(b.dayKey));
  const hour = new Date(now.getTime() + tzOffsetMinutes(timeZone, now) * 60000).getUTCHours();
  return {
    past: open.filter((p) => p.dayKey < today).map((p) => p.dayKey),
    today: hour >= MONEY_HOUR ? (open.find((p) => p.dayKey === today)?._count ?? 0) : 0,
  };
}

export async function todoList(
  user: CurrentUser,
  known: { notPicked: number; late: number },
  now = new Date(),
): Promise<Todo[]> {
  const on = await getFeatures();
  const all = user.allBranches;
  const b = user.branchId ?? "__none__";
  const may = (perm: string, feature: string) => can(user, perm) && on[feature];
  const [requests, damage, waiting, arrived, money] = await Promise.all([
    may("requests.decide", "requests")
      ? db.ownerRequest.count({ where: { status: "WAITING", ...(all ? {} : { branchId: b }) } })
      : 0,
    may("damage.decide", "damage")
      ? db.damageReport.count({ where: { AND: [damageScope(user), { status: "WAITING" }] } })
      : 0,
    // The office does not make batches or scan boxes. It sees these numbers in the cards.
    !all && may("batches.manage", "batches")
      ? db.shipment.groupBy({
          by: ["toCityId"],
          where: { status: "SAVED", batchId: null, originBranchId: b },
          _count: true,
        })
      : [],
    !all && may("scan.do", "scan") ? db.shipment.count({ where: { destBranchId: b, status: "ARRIVED" } }) : 0,
    !all && user.branchId && may("moneycheck.do", "money_check")
      ? moneyDays(user.branchId, user.timeZone, now)
      : { past: [], today: 0 },
  ]);
  const cities = waiting.length
    ? await db.city.findMany({ where: { id: { in: waiting.map((w) => w.toCityId) } }, select: { name: true } })
    : [];
  const list: Todo[] = [
    { key: "money_past", count: money.past.length, day: money.past[0] },
    { key: "requests", count: requests },
    { key: "damage", count: damage },
    { key: "arrived", count: arrived },
    { key: "batch", count: waiting.reduce((n, w) => n + w._count, 0), names: cities.map((c) => c.name).sort() },
    // The same items are in "Refunds and returns" for who answers them. Two rows for one job would be too much.
    { key: "not_picked", count: all && may("requests.decide", "requests") ? 0 : known.notPicked },
    { key: "late", count: known.late },
    { key: "money_today", count: money.today },
  ];
  return list.filter((t) => t.count > 0);
}
