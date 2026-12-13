import { db } from "@/lib/db";
import { toNum } from "@/lib/money";

/** All prices for one route, as { categoryId: { currency: amount } } */
export async function routePrices(fromCityId: string, toCityId: string) {
  const rows = await db.routePrice.findMany({ where: { fromCityId, toCityId } });
  const map: Record<string, Record<string, number>> = {};
  for (const r of rows) (map[r.categoryId] ??= {})[r.currency] = toNum(r.amount);
  return map;
}
