// Money that goes out of a branch: costs (rent, fuel, tea) and cash taken to the bank.
// Nothing is ever deleted. A wrong line is "removed" with a reason, and everybody can still see it.
// Refunds to customers are NOT here: they are payments with a minus (see api/v1/requests).
import { db } from "@/lib/db";
import { round2, toNum } from "@/lib/money";

export type MoneyOutSum = { currency: string; cost: number; bank: number; count: number };

/** Money out of one branch on one day, per money type. onlyCash = only what was taken from the cash box. */
export async function moneyOutOnDay(branchId: string, day: string, onlyCash = false): Promise<MoneyOutSum[]> {
  const rows = await db.moneyOut.groupBy({
    by: ["currency", "kind"],
    where: { branchId, dayKey: day, removedAt: null, ...(onlyCash ? { paymentType: { kind: "CASH" } } : {}) },
    _sum: { amount: true },
    _count: { _all: true },
  });
  const out = new Map<string, MoneyOutSum>();
  for (const r of rows) {
    const x = out.get(r.currency) ?? { currency: r.currency, cost: 0, bank: 0, count: 0 };
    x[r.kind === "BANK" ? "bank" : "cost"] = round2(toNum(r._sum.amount));
    x.count += r._count._all;
    out.set(r.currency, x);
  }
  return [...out.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}
