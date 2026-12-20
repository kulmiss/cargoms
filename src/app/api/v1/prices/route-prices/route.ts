import { route, query, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { routePrices } from "@/modules/prices/service";

// Prices for one route, used by the counter form to show the price live.
export const GET = route({ perm: "shipments.create" }, async ({ req }) => {
  const q = query(req);
  const from = q.get("from"),
    to = q.get("to");
  if (!from || !to) fail(400, "Missing route.");
  const [prices, categories] = await Promise.all([
    routePrices(from!, to!),
    db.category.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { name: "asc" }] }),
  ]);
  return { prices, categories };
});
