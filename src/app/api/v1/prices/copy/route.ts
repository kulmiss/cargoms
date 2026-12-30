import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { many } from "@/lib/plural";

const Schema = z.object({
  fromCityId: z.string(),
  toCityId: z.string(),
  sourceFrom: z.string(),
  sourceTo: z.string(),
  alsoBack: z.boolean().default(false),
});

// Copy all prices from one route to another (and maybe the way back too).
export const POST = route({ perm: "prices.manage" }, async ({ req, user }) => {
  const d = await body(req, Schema);
  // Same rule as when prices are typed: we only send between two different cities.
  if (d.fromCityId === d.toCityId) fail(400, "From and to city must be different.");
  const src = await db.routePrice.findMany({ where: { fromCityId: d.sourceFrom, toCityId: d.sourceTo } });
  if (!src.length) fail(400, "This route has no prices. Please pick another route.");
  if (d.sourceFrom === d.fromCityId && d.sourceTo === d.toCityId && !d.alsoBack)
    fail(400, "This is the same route. Please pick another route.");
  const targets = [[d.fromCityId, d.toCityId], ...(d.alsoBack ? [[d.toCityId, d.fromCityId]] : [])];
  await db.$transaction(async (tx) => {
    for (const [f, t] of targets) {
      for (const p of src) {
        await tx.routePrice.upsert({
          where: {
            fromCityId_toCityId_categoryId_currency: {
              fromCityId: f,
              toCityId: t,
              categoryId: p.categoryId,
              currency: p.currency,
            },
          },
          create: { fromCityId: f, toCityId: t, categoryId: p.categoryId, currency: p.currency, amount: p.amount },
          update: { amount: p.amount },
        });
      }
    }
  });
  await logActivity({
    user,
    action: "price.copy",
    entity: "route",
    entityId: `${d.fromCityId}>${d.toCityId}`,
    summary: `Copied ${many(src.length, "price")} to ${many(targets.length, "route")}`,
    branchId: null,
  });
  return { ok: true, count: src.length };
});
