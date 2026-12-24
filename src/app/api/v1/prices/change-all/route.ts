import { createHash } from "crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { toNum } from "@/lib/money";
import { MAX_MONEY } from "@/lib/limits";
import { ROUND_STEPS, changedPrice } from "@/lib/price-change";
import { many } from "@/lib/plural";

const Schema = z.object({
  percent: z
    .number({ error: "Please type a number, like 5 or -5." })
    .min(-90, "You can lower prices by 90% at most.")
    .max(500, "You can raise prices by 500% at most.")
    .refine((n) => n !== 0, "Please type a number that is not 0."),
  roundTo: z
    .number()
    .refine((n) => (ROUND_STEPS as readonly number[]).includes(n), "Please pick how to round.")
    .default(0.01),
  categoryId: z.string().nullable().default(null),
  currency: z.string().length(3).nullable().default(null),
  // The stamp from the check. Without it nothing is saved: the answer only shows what would change.
  stamp: z.string().optional(),
});

type Row = { id: string; amount: Prisma.Decimal };
const stampOf = (rows: Row[], d: { percent: number; roundTo: number }) =>
  createHash("sha256")
    .update(JSON.stringify([d.percent, d.roundTo, rows.map((r) => [r.id, String(r.amount)])]))
    .digest("hex");

// Raise or lower many prices at once, by a percent.
// 1. Without "stamp": shows how many prices change, and a few examples. Nothing is saved.
// 2. With the "stamp" of that check: saves. If any price changed since the check (also a second click), it stops.
//    So 5% can never be added two times by mistake.
export const POST = route({ perm: "prices.manage" }, async ({ req, user }) => {
  const d = await body(req, Schema);
  const where: Prisma.RoutePriceWhereInput = {
    ...(d.categoryId ? { categoryId: d.categoryId } : {}),
    ...(d.currency ? { currency: d.currency } : {}),
  };
  const plan = (rows: { id: string; amount: Prisma.Decimal }[]) =>
    rows.map((r) => {
      const old = toNum(r.amount);
      const now = changedPrice(old, d.percent, d.roundTo);
      if (now > MAX_MONEY) fail(400, "Some prices would be too big.");
      return { id: r.id, old, new: now };
    });

  if (!d.stamp) {
    const rows = await db.routePrice.findMany({
      where,
      orderBy: { id: "asc" },
      select: {
        id: true,
        amount: true,
        currency: true,
        fromCityId: true,
        toCityId: true,
        category: { select: { name: true } },
      },
    });
    const all = plan(rows);
    const cities = await db.city.findMany({ select: { id: true, code: true } });
    const code = (id: string) => cities.find((c) => c.id === id)?.code ?? "-";
    const changes = all.map((p, i) => ({ ...p, row: rows[i] })).filter((p) => p.old !== p.new);
    // One example for each category and money type, so every kind of price can be checked.
    const seen = new Set<string>();
    const examples = changes.filter((c) => {
      const k = `${c.row.category.name}|${c.row.currency}`;
      return seen.has(k) ? false : !!seen.add(k);
    });
    return {
      saved: false,
      count: changes.length,
      routes: new Set(changes.map((c) => `${c.row.fromCityId}>${c.row.toCityId}`)).size,
      stamp: stampOf(rows, d),
      examples: examples.slice(0, 12).map((c) => ({
        route: `${code(c.row.fromCityId)} → ${code(c.row.toCityId)}`,
        category: c.row.category.name,
        currency: c.row.currency,
        old: c.old,
        new: c.new,
      })),
    };
  }

  const changes = await db.$transaction(
    async (tx) => {
      // One "change all" at a time, and no price may change between the check and the save.
      await tx.$executeRaw`LOCK TABLE "RoutePrice" IN SHARE ROW EXCLUSIVE MODE`;
      const rows = await tx.routePrice.findMany({
        where,
        orderBy: { id: "asc" },
        select: { id: true, amount: true, fromCityId: true, toCityId: true, categoryId: true, currency: true },
      });
      if (stampOf(rows, d) !== d.stamp)
        fail(409, "The prices changed since you looked. Nothing was saved now. Please check the new prices.");
      const all = plan(rows).map((p, i) => ({ ...p, row: rows[i] }));
      const list = all.filter((p) => p.old !== p.new);
      // Prices that get the same new amount are saved together (few database calls, also with many routes).
      const byAmount = new Map<number, string[]>();
      for (const c of list) byAmount.set(c.new, [...(byAmount.get(c.new) ?? []), c.id]);
      for (const [amount, ids] of byAmount)
        await tx.routePrice.updateMany({ where: { id: { in: ids } }, data: { amount } });
      return list;
    },
    { timeout: 30_000 },
  );
  if (changes.length) {
    const line = (c: (typeof changes)[number]) => ({
      fromCityId: c.row.fromCityId,
      toCityId: c.row.toCityId,
      categoryId: c.row.categoryId,
      currency: c.row.currency,
    });
    await logActivity({
      user,
      action: "price.change_all",
      entity: "route",
      entityId: "all",
      summary: `${d.percent > 0 ? "Raised" : "Lowered"} ${many(changes.length, "price")} by ${Math.abs(d.percent)}%`,
      before: changes.map((c) => ({ ...line(c), old: c.old })),
      after: changes.map((c) => ({ ...line(c), new: c.new })),
      branchId: null,
    });
  }
  return { saved: true, count: changes.length };
});
