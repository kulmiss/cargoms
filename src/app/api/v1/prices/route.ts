import { z } from "zod";
import { MAX_MONEY } from "@/lib/limits";
import { route, body, query, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { routePrices } from "@/modules/prices/service";
import { toNum } from "@/lib/money";
import { many } from "@/lib/plural";

// Overview: which routes have prices
export const GET = route({ perm: "prices.manage" }, async ({ req }) => {
  const q = query(req);
  const from = q.get("from"),
    to = q.get("to");
  if (from && to) return { prices: await routePrices(from, to) };
  const rows = await db.routePrice.groupBy({ by: ["fromCityId", "toCityId"], _count: true });
  return { routes: rows.map((r) => ({ fromCityId: r.fromCityId, toCityId: r.toCityId, count: r._count })) };
});

const Schema = z.object({
  fromCityId: z.string(),
  toCityId: z.string(),
  items: z.array(
    z.object({
      categoryId: z.string(),
      currency: z.string().length(3),
      amount: z.number().min(0).max(MAX_MONEY).nullable(),
    }),
  ),
});

// Only the owner and super admin can change prices.
export const PUT = route({ perm: "prices.manage" }, async ({ req, user }) => {
  const { fromCityId, toCityId, items } = await body(req, Schema);
  if (fromCityId === toCityId) fail(400, "From and to city must be different.");
  const before = await routePrices(fromCityId, toCityId);
  const changes: { categoryId: string; currency: string; old: number | null; new: number | null }[] = [];
  await db.$transaction(async (tx) => {
    for (const it of items) {
      const old = before[it.categoryId]?.[it.currency] ?? null;
      if (old === it.amount) continue;
      changes.push({ categoryId: it.categoryId, currency: it.currency, old, new: it.amount });
      const where = {
        fromCityId_toCityId_categoryId_currency: {
          fromCityId,
          toCityId,
          categoryId: it.categoryId,
          currency: it.currency,
        },
      };
      if (it.amount == null)
        await tx.routePrice.deleteMany({
          where: { fromCityId, toCityId, categoryId: it.categoryId, currency: it.currency },
        });
      else
        await tx.routePrice.upsert({
          where,
          create: { fromCityId, toCityId, categoryId: it.categoryId, currency: it.currency, amount: it.amount },
          update: { amount: it.amount },
        });
    }
  });
  if (changes.length) {
    const cities = await db.city.findMany({ where: { id: { in: [fromCityId, toCityId] } } });
    const n = (id: string) => cities.find((c) => c.id === id)?.code ?? id;
    await logActivity({
      user,
      action: "price.update",
      entity: "route",
      entityId: `${fromCityId}>${toCityId}`,
      summary: `Changed ${many(changes.length, "price")} on ${n(fromCityId)} → ${n(toCityId)}`,
      before: changes.map((c) => ({ ...c, new: undefined })),
      after: changes.map((c) => ({ ...c, old: undefined })),
      branchId: null,
    });
  }
  return { prices: await routePrices(fromCityId, toCityId), changed: changes.length };
});
